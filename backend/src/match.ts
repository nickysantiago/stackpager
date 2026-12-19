import type { AffectedProduct } from "./advisory.ts";
import type { Sql } from "./db.ts";
import { daysAgo, HISTORY_DAYS } from "./store.ts";
import { tools } from "./tools.ts";
import { checkVersion, describeFix, type Answer } from "./versions.ts";

// Decides which alerts a stack gets. Emails will use the same rules.

export const SEVERITIES = ["critical", "high", "medium", "low"];
const NEWS = ["end-of-life", "release", "incident"];
export const WEEKS = (HISTORY_DAYS / 7) | 0;

export type StackInput = {
  id: string;
  /** Alerts before `since` are only included if they're known to affect the version. */
  tools: { id: string; version: string; since: string }[];
  minSeverity: string;
  news: string[];
  paused: boolean;
  handled: Set<string>;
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

/** Why a stack isn't alerted: one of its settings, a version that isn't affected, or an alert from before the tool was added. */
export type Reason = "severity" | "unrated" | "news" | "version" | "old";

export class InvalidInput extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Checks what came in over the network. Everything the rest of this file relies on is checked here. */
export function readStacks(input: unknown): StackInput[] {
  const check = (ok: boolean, message: string) => {
    if (!ok) throw new InvalidInput(message);
  };
  check(Array.isArray(input) && input.length <= 100, "stacks must be a list of up to 100");
  return (input as unknown[]).map((stack) => {
    if (!isRecord(stack)) throw new InvalidInput("each stack must be an object");
    const { id, tools: picked, minSeverity, news, paused = false, handled = [] } = stack;
    check(typeof id === "string" && id.length <= 200, "a stack needs an id");
    check(SEVERITIES.includes(minSeverity as string), `minSeverity must be one of: ${SEVERITIES.join(", ")}`);
    check(Array.isArray(news) && news.every((kind) => NEWS.includes(kind)), `news can have: ${NEWS.join(", ")}`);
    check(typeof paused === "boolean", "paused must be true or false");
    check(
      Array.isArray(handled) && handled.length <= 50_000 && handled.every((entry) => typeof entry === "string"),
      "handled must be a list of alert ids",
    );
    check(Array.isArray(picked) && picked.length <= 200, "tools must be a list");
    return {
      id: id as string,
      tools: (picked as unknown[]).map((tool) => {
        if (!isRecord(tool)) throw new InvalidInput("each tool must be an object");
        const { id: toolId, version = "", since = "" } = tool;
        check(typeof toolId === "string" && Object.hasOwn(tools, toolId), `unknown tool: ${toolId}`);
        check(typeof version === "string" && version.length <= 60, "version must be a short text");
        check(typeof since === "string" && /^(\d{4}-\d\d-\d\d)?$/.test(since), "since must be a date like 2026-01-31");
        return { id: toolId as string, version: (version as string).trim(), since: since as string };
      }),
      minSeverity: minSeverity as string,
      news: news as string[],
      paused: paused as boolean,
      handled: new Set(handled as string[]),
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

/** `current` is false for older alerts that may not apply. They only show up in the history by week. */
async function matchStack(sql: Sql, data: Data, stack: StackInput): Promise<Match[]> {
  const matches = new Map<string, Match>();
  for (const { id: toolId, version, since } of stack.tools) {
    for (const [id, { answer, action }] of await getVerdicts(sql, data, toolId, version)) {
      const alert = data.alerts.get(id)!;
      if (answer === "no" || blockedByRules(alert, stack)) continue;
      const current = answer === "yes" || alert.published >= since;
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
const rank = ({ severity }: Alert) => (severity ? SEVERITIES.indexOf(severity) : SEVERITIES.length);
const worstOf = (alerts: Alert[]) =>
  SEVERITIES.find((severity) => alerts.some((alert) => alert.severity === severity)) ?? null;

/** Vulnerabilities by the week they were published, oldest first. The last week ends today. */
function groupByWeek(matches: Match[]) {
  const groups = Map.groupBy(
    matches.filter(({ alert }) => alert.kind === "vulnerability"),
    ({ alert }) => Math.floor((Date.parse(daysAgo(0)) - Date.parse(alert.published)) / (7 * 86_400_000)),
  );
  return Array.from({ length: WEEKS }, (_, index) => {
    const ago = WEEKS - 1 - index;
    const alerts = (groups.get(ago) ?? []).map(({ alert }) => alert).sort((a, b) => rank(a) - rank(b));
    return {
      start: daysAgo(ago * 7 + 6),
      count: alerts.length,
      worst: worstOf(alerts),
      top: alerts.slice(0, 3).map(({ title, severity }) => ({ title, severity })),
    };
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
      weeks: groupByWeek(matches),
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

const VIEWS = ["open", "vulnerabilities", "news", "all"] as const;
export type View = (typeof VIEWS)[number];
type Item = Awaited<ReturnType<typeof matchStacks>>[number];
const inView = (item: Item, view: View) =>
  view === "open"
    ? item.open
    : view === "vulnerabilities"
      ? item.kind === "vulnerability"
      : view === "news"
        ? item.kind !== "vulnerability"
        : true;

export function readView(view: unknown): View {
  if (!VIEWS.includes(view as View)) throw new InvalidInput(`view must be one of: ${VIEWS.join(", ")}`);
  return view as View;
}

export async function listMatches(sql: Sql, stacks: StackInput[], view: View, limit: number) {
  const items = await matchStacks(sql, stacks);
  const counts = Object.fromEntries(VIEWS.map((name) => [name, items.filter((item) => inView(item, name)).length]));
  return { counts, alerts: items.filter((item) => inView(item, view)).slice(0, limit) };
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
          : (blockedByRules(alert, stack) ?? (answer === "unknown" && alert.published < since ? "old" : null));
      used.push({ id: toolId, version, answer, action, reason });
    }
    if (used.length > 0)
      results.push({ id: stack.id, alerted: used.some(({ reason }) => reason === null), tools: used });
  }
  return { stacks: results };
}
