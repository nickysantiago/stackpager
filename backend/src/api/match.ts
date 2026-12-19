import type { AffectedProduct } from "../shared/advisory.ts";
import type { Sql } from "../shared/db.ts";
import { daysAgo } from "../shared/dates.ts";
import { tools } from "../shared/tools.ts";
import { checkVersion, describeFix, type Answer } from "./versions.ts";

// Decides which alerts a stack gets. Emails will use the same rules.

export const SEVERITIES = ["critical", "high", "medium", "low"];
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

type Alert = {
  id: string;
  kind: string;
  title: string;
  summary: string;
  cve: string | null;
  severity: string | null;
  cvss: number | null;
  published: string;
  exploited: boolean;
};

/** Why a stack isn't alerted: one of its settings, a version that isn't affected, or an alert from before the stack or the tool was added. */
export type Reason = "severity" | "unrated" | "news" | "version" | "before" | "old";

export class InvalidInput extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isDayOrEmpty = (value: unknown): value is string =>
  typeof value === "string" && /^(\d{4}-\d\d-\d\d)?$/.test(value);

/** Checks the stacks that came in over the network. The rest of this file relies on it. */
export function readStacks(input: unknown): StackInput[] {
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
        check(typeof toolId === "string" && Object.hasOwn(tools, toolId), `unknown tool: ${toolId}`);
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

type Verdict = { answer: Answer; action: string };
type Data = { stamp: string; alerts: Map<string, Alert>; verdicts: Map<string, Promise<Map<string, Verdict>>> };
const cache = new WeakMap<Sql, Promise<Data>>();

/**
 * Every alert, without its details. Kept in memory until a source has been
 * checked again, because most requests need a large part of it.
 */
async function getData(sql: Sql): Promise<Data> {
  const [row] = await sql`select coalesce(max(checked_at)::text, '') || ' ' || current_date as stamp from sources`;
  const stamp = row!.stamp as string;
  const current = await cache.get(sql)?.catch(() => undefined);
  if (current?.stamp === stamp) return current;
  const loading = (async () => {
    const alerts = await sql<Alert[]>`
      select a.id, a.kind, a.title, left(a.description, 600) as summary, a.cve, a.severity, a.cvss_score as cvss, a.published, x.cve is not null as exploited
      from alerts a left join exploited x on x.cve = a.cve
      order by a.published desc, a.id desc`;
    return { stamp, alerts: new Map(alerts.map((alert) => [alert.id, { ...alert }])), verdicts: new Map() };
  })();
  cache.set(sql, loading);
  return loading;
}

export function describeAction(
  kind: string,
  toolId: string,
  version: string,
  products: Omit<AffectedProduct, "toolId">[],
) {
  if (kind === "end-of-life") return "Move to a supported version";
  if (kind === "release") return "Read the release notes before upgrading";
  return describeFix(toolId, version, products);
}

/** The answer for each of a tool's alerts. Comparing versions for thousands of alerts takes a moment, so it's kept too. */
function getVerdicts(sql: Sql, data: Data, toolId: string, version: string) {
  const key = `${toolId}\n${version}`;
  const known = data.verdicts.get(key);
  if (known) return known;
  const loading = (async () => {
    const rows = await sql`select alert_id, affected from alert_tools where tool_id = ${toolId}`;
    return new Map(
      rows.flatMap(({ alert_id: id, affected }): [string, Verdict][] => {
        const kind = data.alerts.get(id)?.kind;
        return kind
          ? [
              [
                id,
                {
                  answer: checkVersion(toolId, version, affected),
                  action: describeAction(kind, toolId, version, affected),
                },
              ],
            ]
          : [];
      }),
    );
  })();
  if (data.verdicts.size >= 500) data.verdicts.clear();
  data.verdicts.set(key, loading);
  loading.catch(() => data.verdicts.delete(key));
  return loading;
}

function blockedByRules(alert: Alert, { minSeverity, news }: StackInput): Reason | null {
  if (alert.kind !== "vulnerability") return news.includes(alert.kind) ? null : "news";
  if (minSeverity === "low") return null;
  if (!alert.severity) return "unrated";
  return SEVERITIES.indexOf(alert.severity) <= SEVERITIES.indexOf(minSeverity) ? null : "severity";
}

type Match = { alert: Alert; toolIds: string[]; action: string; current: boolean };

/** `current` is false for alerts from before the stack, and older ones that may not apply. They only show up in the history by month. */
async function matchStack(sql: Sql, data: Data, stack: StackInput): Promise<Match[]> {
  const matches = new Map<string, Match>();
  for (const { id: toolId, version, since } of stack.tools) {
    for (const [id, { answer, action }] of await getVerdicts(sql, data, toolId, version)) {
      const alert = data.alerts.get(id)!;
      if (answer === "no" || blockedByRules(alert, stack)) continue;
      const current = alert.published >= stack.since && (answer === "yes" || alert.published >= since);
      const match = matches.get(id);
      if (!match) {
        matches.set(id, { alert, toolIds: [toolId], action, current });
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
async function matchStacks(sql: Sql, stacks: StackInput[]) {
  const data = await getData(sql);
  const merged = new Map<string, { match: Match; stacks: StackInput[] }>();
  for (const stack of stacks) {
    for (const match of await matchStack(sql, data, stack)) {
      if (!match.current) continue;
      const entry = merged.get(match.alert.id);
      if (entry) {
        entry.stacks.push(stack);
        entry.match.toolIds = [...new Set([...entry.match.toolIds, ...match.toolIds])];
        // Stacks on different versions need different upgrades, so then it lists all of them.
        if (entry.match.action !== match.action) {
          const [toolId] = entry.match.toolIds;
          entry.match.action = (await getVerdicts(sql, data, toolId!, "")).get(match.alert.id)!.action;
        }
      } else {
        merged.set(match.alert.id, { match, stacks: [stack] });
      }
    }
  }
  return [...merged.values()]
    .map((entry) => toItem(entry.match, entry.stacks))
    .sort((a, b) => newestFirst({ alert: a }, { alert: b }));
}

export async function summarize(sql: Sql, stacks: StackInput[]) {
  const data = await getData(sql);
  const summaries: Record<string, object> = {};
  for (const stack of stacks) {
    const matches = await matchStack(sql, data, stack);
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
  const latest = (
    await matchStacks(
      sql,
      stacks.filter(({ paused }) => !paused),
    )
  )
    .filter(({ open }) => open)
    .slice(0, 4);
  return { stacks: summaries, latest };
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
export function readQuery(input: Record<string, unknown>): Query {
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
    tools: choices("tools", Object.keys(tools)),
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

export async function listMatches(sql: Sql, stacks: StackInput[], query: Query, limit: number) {
  const items = (await matchStacks(sql, stacks)).filter(({ published }) => published >= query.since);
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
    alerts: without(null).sort(SORTS[query.sort]).slice(0, limit),
  };
}

/** What one alert means for each stack that uses one of its tools. Null if there's no such alert. */
export async function explainAlert(sql: Sql, stacks: StackInput[], id: string) {
  const data = await getData(sql);
  const alert = data.alerts.get(id);
  if (!alert) return null;
  const results = [];
  for (const stack of stacks) {
    const used = [];
    for (const { id: toolId, version, since } of stack.tools) {
      const verdict = (await getVerdicts(sql, data, toolId, version)).get(id);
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
