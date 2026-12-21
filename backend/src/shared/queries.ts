import { SEVERITIES, type AffectedProduct } from "./advisory.ts";
import type { Queryable } from "./db.ts";
import { InvalidInput, oneOf, wholeNumber } from "./input.ts";
import { sourceInfo } from "./source-info.ts";
import { tools } from "./tools.ts";
import { describeAction } from "./versions.ts";

// What both APIs answer straight from the collector's tables. The app's API stops
// using these once it asks the collector's API instead.

const KINDS = ["vulnerability", "end-of-life", "release"];

/** Sources that haven't worked for three rounds. Without this, "no alerts" could just mean "not looking". */
export async function getStatus(sql: Queryable) {
  const rows = new Map((await sql`select * from sources`).map((row) => [row.name, row]));
  const list = Object.values(sourceInfo).map(({ name, label, every }) => {
    const row = rows.get(name);
    const late = !row?.succeeded_at || Date.now() - row.succeeded_at.getTime() > 3 * every;
    return {
      name,
      label,
      checked: row?.checked_at ?? null,
      succeeded: row?.succeeded_at ?? null,
      late,
      error: row?.error ?? null,
    };
  });
  return { ok: list.every(({ late }) => !late), sources: list };
}

/** What each tool is covered for, so a tool nobody watches doesn't look safe. */
export function getTools() {
  return Object.entries(tools).map(([id, { packages, products, endoflife }]) => ({
    id,
    vulnerabilities: Boolean(packages || products),
    support: Boolean(endoflife),
  }));
}

export async function listAlerts(sql: Queryable, query: URLSearchParams) {
  const toolIds = query.get("tools")?.split(",").filter(Boolean);
  const unknown = toolIds?.filter((id) => !Object.hasOwn(tools, id)) ?? [];
  if (unknown.length > 0) throw new InvalidInput(`unknown tools: ${unknown.join(", ")}`);
  const kind = oneOf(query.get("kind"), KINDS, "kind");
  const minimum = oneOf(query.get("severity"), SEVERITIES, "severity");
  const since = query.get("since");
  if (since !== null && !/^\d{4}-\d\d-\d\d$/.test(since))
    throw new InvalidInput("since must be a date like 2026-01-31");
  const limit = wholeNumber(query.get("limit"), "limit", 50, 200);
  const offset = wholeNumber(query.get("offset"), "offset", 0, 1_000_000);

  const rows = await sql`
    select a.id, a.kind, a.title, a.cve, a.severity, a.cvss_score as cvss, a.published,
      e.probability as "exploitProbability", x.added as "exploitedSince",
      (select json_agg(t.tool_id order by t.tool_id) from alert_tools t where t.alert_id = a.id) as tools,
      count(*) over ()::int as total
    from alerts a
    left join epss e on e.cve = a.cve
    left join exploited x on x.cve = a.cve
    where true
      ${toolIds ? sql`and exists (select 1 from alert_tools t where t.alert_id = a.id and t.tool_id = any(${toolIds}))` : sql``}
      ${kind ? sql`and a.kind = ${kind}` : sql``}
      ${minimum ? sql`and a.severity = any(${SEVERITIES.slice(0, SEVERITIES.indexOf(minimum) + 1)})` : sql``}
      ${since ? sql`and a.published >= ${since}` : sql``}
      ${query.has("exploited") ? sql`and x.cve is not null` : sql``}
    order by a.published desc, a.id desc
    limit ${limit} offset ${offset}`;
  return { total: rows[0]?.total ?? 0, alerts: rows.map(({ total: _, ...alert }) => alert) };
}

/** The fields of an alert's details that code depends on. The rest is passed on as it is. */
type Details = { id: string; kind: string; tools: { id: string; affected: Omit<AffectedProduct, "toolId">[] }[] };

export async function getAlert(sql: Queryable, id: string) {
  const [alert] = await sql<Details[]>`
    select a.id, a.kind, a.title, a.description, a.cve, a.severity, a.cvss_score as cvss, a.cvss_vector as "cvssVector",
      a.weakness, a.publisher, a.published, a.updated_at as updated, a.links,
      case when e.cve is null then null else json_build_object('probability', e.probability, 'percentile', e.percentile,
        'date', (select cursor ->> 'date' from sources where name = 'epss')) end as epss,
      case when x.cve is null then null else json_build_object('since', x.added, 'ransomware', x.ransomware) end as exploited,
      (select json_agg(json_build_object('id', t.tool_id, 'affected', t.affected) order by t.tool_id)
        from alert_tools t where t.alert_id = a.id) as tools
    from alerts a
    left join epss e on e.cve = a.cve
    left join exploited x on x.cve = a.cve
    where a.id = ${id.toLowerCase()}`;
  if (!alert) return null;
  return {
    ...alert,
    tools: alert.tools.map((tool) => ({ ...tool, action: describeAction(alert.kind, tool.id, "", tool.affected) })),
  };
}
