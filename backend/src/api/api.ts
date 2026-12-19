import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { connect, migrate, type Sql } from "../shared/db.ts";
import {
  describeAction,
  explainAlert,
  InvalidInput,
  listMatches,
  readQuery,
  readStacks,
  SEVERITIES,
  summarize,
} from "./match.ts";
import { sourceInfo } from "../shared/source-info.ts";
import { tools } from "../shared/tools.ts";

// An API over public data. Stacks are sent along with each request and never
// saved, because there's no sign-in yet to keep them private.

const MAX_BODY = 2_000_000;
const KINDS = ["vulnerability", "end-of-life", "release"];

function oneOf(value: string | null, allowed: string[], name: string) {
  if (value !== null && !allowed.includes(value))
    throw new InvalidInput(`${name} must be one of: ${allowed.join(", ")}`);
  return value;
}

function wholeNumber(value: string | null, name: string, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^\d{1,7}$/.test(value) || Number(value) > max) throw new InvalidInput(`${name} must be a number up to ${max}`);
  return Number(value);
}

/** Sources that haven't worked for three rounds. Without this, "no alerts" could just mean "not looking". */
async function getStatus(sql: Sql) {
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
function getTools() {
  return Object.entries(tools).map(([id, { packages, products, endoflife }]) => ({
    id,
    vulnerabilities: Boolean(packages || products),
    support: Boolean(endoflife),
  }));
}

async function listAlerts(sql: Sql, query: URLSearchParams) {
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

async function getAlert(sql: Sql, id: string) {
  const [alert] = await sql`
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
  const { tools: affected, ...rest } = alert;
  return {
    ...rest,
    tools: affected.map((tool: { id: string; affected: [] }) => ({
      ...tool,
      action: describeAction(alert.kind, tool.id, "", tool.affected),
    })),
  };
}

/** Questions about stacks. They're POST requests because a stack is too long for an address. */
async function match(sql: Sql, path: string, body: unknown): Promise<unknown> {
  if (typeof body !== "object" || body === null) throw new InvalidInput("send a JSON object");
  const { stacks: input, limit, alert, ...query } = body as Record<string, unknown>;
  const stacks = readStacks(input);
  if (path === "/match/summary") return { ...(await summarize(sql, stacks)), status: await getStatus(sql) };
  if (path === "/match/alerts")
    return listMatches(sql, stacks, readQuery(query), wholeNumber(String(limit ?? 50), "limit", 50, 1000));
  return explainAlert(sql, stacks, String(alert).toLowerCase());
}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new InvalidInput("that's too much at once");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new InvalidInput("send valid JSON");
  }
}

async function route(sql: Sql, url: URL): Promise<unknown> {
  if (url.pathname === "/health") return { ok: true };
  if (url.pathname === "/status") return getStatus(sql);
  if (url.pathname === "/tools") return { tools: getTools() };
  if (url.pathname === "/alerts") return listAlerts(sql, url.searchParams);
  const id = /^\/alerts\/([\w.-]{1,100})$/.exec(url.pathname)?.[1];
  return id ? getAlert(sql, id) : null;
}

export function createApi(sql: Sql) {
  const send = (response: ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
    });
    response.end(JSON.stringify(body));
  };
  return createServer(async (request: IncomingMessage, response) => {
    try {
      const url = URL.parse(request.url ?? "/", "http://localhost");
      const method = /^\/match\/(summary|alerts|alert)$/.test(url?.pathname ?? "") ? "POST" : "GET";
      if (request.method !== method) return send(response, 405, { error: `only ${method} is supported here` });
      const body =
        url && (method === "POST" ? await match(sql, url.pathname, await readBody(request)) : await route(sql, url));
      if (body) send(response, 200, body);
      else send(response, 404, { error: "not found" });
    } catch (error) {
      if (error instanceof InvalidInput) return send(response, 400, { error: error.message });
      console.error(error);
      send(response, 500, { error: "something went wrong" });
    }
  });
}

if (import.meta.main) {
  const sql = connect();
  await migrate(sql);
  createApi(sql).listen(4000, () => console.log("api: listening"));
  // Docker stops containers with SIGTERM, which Node ignores as a container's main process.
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
}
