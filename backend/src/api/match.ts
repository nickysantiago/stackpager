import { daysAgo } from "../shared/dates.ts";
import { InvalidInput } from "../shared/input.ts";
import type { Collector, ToolAlert } from "./collector.ts";

// Decides which alerts a stack gets. Emails will use the same rules.

/** From worst to least. */
const SEVERITIES = ["critical", "high", "medium", "low"];
const NEWS = ["end-of-life", "release", "incident"];
/** Alerts are kept for a year, which always covers this many calendar months. */
const MONTHS = 12;

export type StackInput = {
  id: string;
  /** Alerts before `since` are only included if they're known to affect the version. */
  tools: { id: string; version: string; since: string }[];
  minSeverity: string;
  news: string[];
  paused: boolean;
  handled: Set<string>;
  /** Alerts from before this day are left out, whatever the version. Can be empty. */
  since: string;
};

type Alert = Omit<ToolAlert, "answer" | "action">;

/** Why a stack isn't alerted: one of its settings, a version that isn't affected, or an alert from before the stack or the tool was added. */
export type Reason = "severity" | "unrated" | "news" | "version" | "before" | "old";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isDayOrEmpty = (value: unknown): value is string =>
  typeof value === "string" && /^(\d{4}-\d\d-\d\d)?$/.test(value);

/** The ids of the tools that people can have in a stack. */
export async function getToolIds(collector: Collector) {
  return new Set((await collector.getTools()).tools.map(({ id }) => id));
}

/** Checks the stacks that came in over the network. The rest of this file relies on it. */
export function readStacks(input: unknown, toolIds: Set<string>): StackInput[] {
  const check = (ok: boolean, message: string) => {
    if (!ok) throw new InvalidInput(message);
  };
  check(Array.isArray(input) && input.length <= 100, "stacks must be a list of up to 100");
  return (input as unknown[]).map((stack) => {
    if (!isRecord(stack)) throw new InvalidInput("each stack must be an object");
    const { id, tools: picked, minSeverity, news, paused = false, handled = [], since: start = "" } = stack;
    check(typeof id === "string" && id.length <= 200, "a stack needs an id");
    check(SEVERITIES.includes(minSeverity as string), `minSeverity must be one of: ${SEVERITIES.join(", ")}`);
    check(Array.isArray(news) && news.every((kind) => NEWS.includes(kind)), `news can have: ${NEWS.join(", ")}`);
    check(typeof paused === "boolean", "paused must be true or false");
    check(
      Array.isArray(handled) && handled.length <= 50_000 && handled.every((entry) => typeof entry === "string"),
      "handled must be a list of alert ids",
    );
    if (!isDayOrEmpty(start)) throw new InvalidInput("since must be a date like 2026-01-31");
    check(Array.isArray(picked) && picked.length <= 200, "tools must be a list");
    return {
      id: id as string,
      tools: (picked as unknown[]).map((tool) => {
        if (!isRecord(tool)) throw new InvalidInput("each tool must be an object");
        const { id: toolId, version = "", since = "" } = tool;
        check(typeof toolId === "string" && toolIds.has(toolId), `unknown tool: ${toolId}`);
        check(typeof version === "string" && version.length <= 60, "version must be a short text");
        if (!isDayOrEmpty(since)) throw new InvalidInput("since must be a date like 2026-01-31");
        return { id: toolId as string, version: (version as string).trim(), since };
      }),
      minSeverity: minSeverity as string,
      news: news as string[],
      paused: paused as boolean,
      handled: new Set(handled as string[]),
      since: start,
    };
  });
}

function blockedByRules(alert: Pick<Alert, "kind" | "severity">, { minSeverity, news }: StackInput): Reason | null {
  if (alert.kind !== "vulnerability") return news.includes(alert.kind) ? null : "news";
  if (minSeverity === "low") return null;
  if (!alert.severity) return "unrated";
  return SEVERITIES.indexOf(alert.severity) <= SEVERITIES.indexOf(minSeverity) ? null : "severity";
}

type Match = { alert: Alert; toolIds: string[]; action: string; current: boolean };

/** `current` is false for alerts from before the stack, and older ones that may not apply. They only show up in the history by month. */
async function matchStack(collector: Collector, stack: StackInput): Promise<Match[]> {
  const lists = await Promise.all(stack.tools.map(({ id, version }) => collector.getToolAlerts(id, version)));
  const matches = new Map<string, Match>();
  for (const [index, { id: toolId, since }] of stack.tools.entries()) {
    for (const { answer, action, ...alert } of lists[index]!) {
      if (blockedByRules(alert, stack)) continue;
      const current = alert.published >= stack.since && (answer === "yes" || alert.published >= since);
      const match = matches.get(alert.id);
      if (!match) {
        matches.set(alert.id, { alert, toolIds: [toolId], action, current });
      } else {
        match.toolIds.push(toolId);
        if (current && !match.current) Object.assign(match, { action, current });
      }
    }
  }
  return [...matches.values()].sort(newestFirst);
}

const newestFirst = (a: { alert: Alert }, b: { alert: Alert }) =>
  b.alert.published.localeCompare(a.alert.published) || b.alert.id.localeCompare(a.alert.id);
const worstOf = (alerts: Alert[]) =>
  SEVERITIES.find((severity) => alerts.some((alert) => alert.severity === severity)) ?? null;

/** Vulnerabilities by the calendar month they were published, oldest first. The last month is the current one. */
function groupByMonth(matches: Match[]) {
  const [year, thisMonth] = daysAgo(0).split("-").map(Number) as [number, number];
  const groups = Map.groupBy(
    matches.filter(({ alert }) => alert.kind === "vulnerability"),
    ({ alert }) => alert.published.slice(0, 7),
  );
  return Array.from({ length: MONTHS }, (_, index) => {
    const month = new Date(Date.UTC(year, thisMonth - MONTHS + index)).toISOString().slice(0, 7);
    const alerts = groups.get(month) ?? [];
    return { month, severities: countBy(alerts, RATINGS, ({ alert }) => [alert.severity ?? "unrated"]) };
  });
}

function toItem({ alert, toolIds, action }: Match, stacks: StackInput[]) {
  return {
    ...alert,
    toolIds,
    action,
    stacks: stacks.map(({ id }) => id),
    open: stacks.some(({ handled }) => !handled.has(alert.id)),
  };
}

/** The same alert in several stacks becomes one. */
async function matchStacks(collector: Collector, stacks: StackInput[]) {
  const merged = new Map<string, { match: Match; stacks: StackInput[] }>();
  /** By tool, what to do about each alert whatever the version. */
  const general = new Map<string, Map<string, string>>();
  for (const stack of stacks) {
    for (const match of await matchStack(collector, stack)) {
      if (!match.current) continue;
      const { id } = match.alert;
      const entry = merged.get(id);
      if (entry) {
        entry.stacks.push(stack);
        entry.match.toolIds = [...new Set([...entry.match.toolIds, ...match.toolIds])];
        // Stacks on different versions need different upgrades, so then it lists all of them.
        if (entry.match.action !== match.action) {
          const toolId = entry.match.toolIds[0]!;
          if (!general.has(toolId)) {
            const alerts = await collector.getToolAlerts(toolId, "");
            general.set(toolId, new Map(alerts.map((alert) => [alert.id, alert.action])));
          }
          entry.match.action = general.get(toolId)!.get(id) ?? entry.match.action;
        }
      } else {
        merged.set(id, { match, stacks: [stack] });
      }
    }
  }
  return [...merged.values()]
    .map((entry) => toItem(entry.match, entry.stacks))
    .sort((a, b) => newestFirst({ alert: a }, { alert: b }));
}

/** Adds the start of each description, which is only loaded for the alerts that are shown. */
async function addSummaries<T extends { id: string }>(collector: Collector, alerts: T[]) {
  const summaries = await collector.getSummaries(alerts.map(({ id }) => id));
  return alerts.map((alert) => ({ ...alert, summary: summaries.get(alert.id) ?? "" }));
}

export async function summarize(collector: Collector, stacks: StackInput[]) {
  const summaries: Record<string, object> = {};
  for (const stack of stacks) {
    const matches = await matchStack(collector, stack);
    const open = matches
      .filter(({ alert, current }) => current && !stack.handled.has(alert.id))
      .map(({ alert }) => alert);
    const vulnerabilities = open.filter(({ kind }) => kind === "vulnerability");
    summaries[stack.id] = {
      open: open.length,
      openVulnerabilities: vulnerabilities.length,
      worst: worstOf(vulnerabilities),
      months: groupByMonth(matches),
    };
  }
  const active = stacks.filter(({ paused }) => !paused);
  const latest = (await matchStacks(collector, active)).filter(({ open }) => open).slice(0, 4);
  return { stacks: summaries, latest: await addSummaries(collector, latest) };
}

const STATUSES = ["open", "handled", "all"];
const KINDS = ["vulnerability", ...NEWS];
/** "unrated" is for vulnerabilities. News has no severity at all. */
const RATINGS = [...SEVERITIES, "unrated"];
type Item = Awaited<ReturnType<typeof matchStacks>>[number];

const ratingOf = ({ kind, severity }: Item) => (kind === "vulnerability" ? (severity ?? "unrated") : null);
/** Lists start out newest first, and sorting keeps that order for whatever is equal. */
const SORTS: Record<string, (a: Item, b: Item) => number> = {
  newest: () => 0,
  oldest: (a, b) => a.published.localeCompare(b.published),
  severity: (a, b) => placeOf(a) - placeOf(b) || (b.cvss ?? 0) - (a.cvss ?? 0),
};
/** From critical to unrated, and then news. */
const placeOf = (item: Item) => {
  const rating = ratingOf(item);
  return rating ? RATINGS.indexOf(rating) : RATINGS.length;
};

export type Query = {
  status: string;
  /** For these three, an empty set means there's no filter. */
  kinds: Set<string>;
  severities: Set<string>;
  tools: Set<string>;
  /** The first day to include, or nothing. */
  since: string;
  sort: string;
};

/** Checks the filters and order that came in over the network. Each one is optional. */
export function readQuery(input: Record<string, unknown>, toolIds: Set<string>): Query {
  const { status = "open", sort = "newest", since = "" } = input;
  if (!STATUSES.includes(status as string)) throw new InvalidInput(`status must be one of: ${STATUSES.join(", ")}`);
  if (typeof sort !== "string" || !Object.hasOwn(SORTS, sort))
    throw new InvalidInput(`sort must be one of: ${Object.keys(SORTS).join(", ")}`);
  if (!isDayOrEmpty(since)) throw new InvalidInput("since must be a date like 2026-01-31");
  const choices = (name: string, allowed: string[]) => {
    const value = input[name] ?? [];
    if (!Array.isArray(value) || !value.every((entry) => allowed.includes(entry)))
      throw new InvalidInput(`${name} must be a list with any of: ${allowed.join(", ")}`);
    return new Set<string>(value);
  };
  return {
    status: status as string,
    kinds: choices("kinds", KINDS),
    severities: choices("severities", RATINGS),
    tools: choices("tools", [...toolIds]),
    since,
    sort,
  };
}

/** How many alerts there are of each value, with a zero for the ones that don't occur. */
function countBy<T>(items: T[], values: string[], valuesOf: (item: T) => (string | null)[]) {
  const counts = Object.fromEntries(values.map((value) => [value, 0]));
  for (const item of items) for (const value of valuesOf(item)) if (value) counts[value]!++;
  return counts;
}

export async function listMatches(collector: Collector, stacks: StackInput[], query: Query, limit: number) {
  const items = (await matchStacks(collector, stacks)).filter(({ published }) => published >= query.since);
  const has = (chosen: Set<string>, values: (string | null)[]) =>
    chosen.size === 0 || values.some((value) => value !== null && chosen.has(value));
  const filters = {
    status: ({ open }: Item) => query.status === "all" || open === (query.status === "open"),
    kinds: ({ kind }: Item) => has(query.kinds, [kind]),
    severities: (item: Item) => has(query.severities, [ratingOf(item)]),
    tools: ({ toolIds }: Item) => has(query.tools, toolIds),
  };
  /** Each filter's own choices are counted without it, so they show what picking another one would give. */
  const without = (name: keyof typeof filters | null) => {
    const others = Object.entries(filters).flatMap(([key, filter]) => (key === name ? [] : [filter]));
    return items.filter((item) => others.every((filter) => filter(item)));
  };
  const used = [...new Set(stacks.flatMap((stack) => stack.tools.map(({ id }) => id)))];
  return {
    counts: {
      status: countBy(without("status"), STATUSES, ({ open }) => [open ? "open" : "handled", "all"]),
      kinds: countBy(without("kinds"), KINDS, ({ kind }) => [kind]),
      severities: countBy(without("severities"), RATINGS, (item) => [ratingOf(item)]),
      tools: countBy(without("tools"), used, ({ toolIds }) => toolIds),
    },
    alerts: await addSummaries(collector, without(null).sort(SORTS[query.sort]).slice(0, limit)),
  };
}

/** What one alert means for each stack that uses one of its tools. Null if there's no such alert. */
export async function explainAlert(collector: Collector, stacks: StackInput[], id: string) {
  const alert = await collector.getAlert(id);
  if (!alert) return null;
  const about = new Set(alert.tools.map((tool) => tool.id));
  const keyOf = (tool: string, version: string) => `${tool}\n${version}`;
  const versions = stacks
    .flatMap(({ tools }) => tools.map(({ id: tool, version }) => ({ tool, version })))
    .filter(({ tool }) => about.has(tool));
  const answers = await collector.getVerdicts(id, versions);
  const verdicts = new Map(answers.map((verdict) => [keyOf(verdict.tool, verdict.version), verdict]));
  const results = [];
  for (const stack of stacks) {
    const used = [];
    for (const { id: toolId, version, since } of stack.tools) {
      const verdict = verdicts.get(keyOf(toolId, version));
      if (!verdict) continue;
      const { answer, action } = verdict;
      const reason =
        answer === "no"
          ? "version"
          : (blockedByRules(alert, stack) ??
            (alert.published < stack.since
              ? "before"
              : answer === "unknown" && alert.published < since
                ? "old"
                : null));
      used.push({ id: toolId, version, answer, action, reason });
    }
    if (used.length > 0)
      results.push({ id: stack.id, alerted: used.some(({ reason }) => reason === null), tools: used });
  }
  return { stacks: results };
}
