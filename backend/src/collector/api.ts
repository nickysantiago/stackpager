import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { connect, waitForMigrations, type Queryable, type Sql } from "../shared/db.ts";
import { InvalidInput, readBody } from "../shared/input.ts";
import { getAlert, getStatus, getTools, listAlerts } from "../shared/queries.ts";
import { tools } from "../shared/tools.ts";
import { checkVersion, describeAction } from "../shared/versions.ts";

// The collector's own API: what it knows about tools and alerts. It knows nothing
// about users or stacks, and never changes anything. It runs in its own
// container, so an import that fails or takes long can't take it down.
//
// Others rely on these answers. Adding a field is always fine, but removing or
// renaming one needs a /v2/ that runs next to /v1/.

const MAX_SUMMARIES = 1000;
const ALERT_ID = /^[\w.-]{1,100}$/;
const compress = promisify(gzip);

function readVersion(text: string) {
  if (text.length > 60) throw new InvalidInput("version must be a short text");
  return text.trim();
}

function decode(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/** Reads "postgresql@18.3,linux@6.12". Each version is URL-encoded by itself first, because people can type a comma in one. */
function readVersions(text: string) {
  return text.split(",").map((entry) => {
    const [, tool, encoded = ""] = /^([^@]+)@(.*)$/s.exec(entry) ?? [];
    const version = decode(encoded);
    if (!tool || version === null)
      throw new InvalidInput("versions must look like postgresql@18.3,linux@6.12, with each version URL-encoded");
    if (!Object.hasOwn(tools, tool)) throw new InvalidInput(`unknown tool: ${tool}`);
    return { tool, version: readVersion(version) };
  });
}

/** A version's answer is "yes", "no" or "unknown", see checkVersion. */
const judge = (kind: string, tool: string, version: string, affected: Parameters<typeof checkVersion>[2]) => ({
  answer: checkVersion(tool, version, affected),
  action: describeAction(kind, tool, version, affected),
});

/** Every alert about a tool, except the ones that the version is known to be safe from. */
async function listToolAlerts(sql: Queryable, tool: string, version: string) {
  const rows = await sql`
    select a.id, a.kind, a.title, a.cve, a.severity, a.cvss_score as cvss, a.published, x.cve is not null as exploited, t.affected
    from alert_tools t
    join alerts a on a.id = t.alert_id
    left join exploited x on x.cve = a.cve
    where t.tool_id = ${tool}
    order by a.published desc, a.id desc`;
  const alerts = rows.map(({ affected, ...alert }) => ({ ...alert, ...judge(alert.kind, tool, version, affected) }));
  return { alerts: alerts.filter(({ answer }) => answer !== "no") };
}

/** The start of each alert's description, by alert id. Ids that don't exist are left out. */
async function getSummaries(sql: Queryable, body: unknown) {
  const { ids } = (body ?? {}) as { ids?: unknown };
  if (
    !Array.isArray(ids) ||
    ids.length > MAX_SUMMARIES ||
    !ids.every((id) => typeof id === "string" && ALERT_ID.test(id))
  )
    throw new InvalidInput(`ids must be a list of up to ${MAX_SUMMARIES} alert ids`);
  const rows = await sql`select id, left(description, 600) as summary from alerts where id = any(${ids})`;
  return { summaries: Object.fromEntries(rows.map(({ id, summary }) => [id, summary])) };
}

/** Everything about one alert. With versions, also what it means for each of those whose tool it's about. */
async function explainAlert(sql: Queryable, id: string, versions: string | null) {
  const wanted = versions === null ? null : readVersions(versions);
  const alert = await getAlert(sql, id);
  if (!alert || !wanted) return alert;
  return {
    ...alert,
    versions: wanted.flatMap(({ tool, version }) => {
      const match = alert.tools.find(({ id }) => id === tool);
      return match ? [{ tool, version, ...judge(alert.kind, tool, version, match.affected) }] : [];
    }),
  };
}

/** Null if there's nothing at this address. */
async function route(sql: Queryable, url: URL, body: unknown, dataVersion: number): Promise<object | null> {
  const query = url.searchParams;
  switch (url.pathname) {
    case "/v1/version":
      return { dataVersion };
    case "/v1/status":
      return getStatus(sql);
    case "/v1/tools":
      return { tools: getTools() };
    case "/v1/summaries":
      return getSummaries(sql, body);
    case "/v1/alerts":
      return listAlerts(sql, query);
  }
  const tool = /^\/v1\/tools\/([\w.-]+)\/alerts$/.exec(url.pathname)?.[1];
  if (tool)
    return Object.hasOwn(tools, tool) ? listToolAlerts(sql, tool, readVersion(query.get("version") ?? "")) : null;
  const id = /^\/v1\/alerts\/([^/]+)$/.exec(url.pathname)?.[1];
  return id && ALERT_ID.test(id) ? explainAlert(sql, id, query.get("versions")) : null;
}

async function send(
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  body: object,
  dataVersion?: number,
) {
  const zipped = /\bgzip\b/.test(String(request.headers["accept-encoding"]));
  const text = JSON.stringify(body);
  const content = zipped ? await compress(text) : text;
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    vary: "accept-encoding",
    ...(zipped && { "content-encoding": "gzip" }),
    ...(dataVersion !== undefined && { "data-version": dataVersion }),
  });
  response.end(content);
}

export function createCollectorApi(sql: Sql) {
  return createServer(async (request, response) => {
    try {
      const url = URL.parse(request.url ?? "/", "http://localhost");
      if (!url) return await send(request, response, 404, { error: "not found" });
      const method = url.pathname === "/v1/summaries" ? "POST" : "GET";
      if (request.method !== method)
        return await send(request, response, 405, { error: `only ${method} is supported here` });
      const body = method === "POST" ? await readBody(request) : null;
      // Everything is read at one moment, so an answer always belongs to the data version it comes with.
      const { dataVersion, answer } = await sql.begin("isolation level repeatable read read only", async (tx) => {
        const [row] = await tx`select version from data_version`;
        const dataVersion = row!.version as number;
        return { dataVersion, answer: await route(tx, url, body, dataVersion) };
      });
      await send(request, response, answer ? 200 : 404, answer ?? { error: "not found" }, dataVersion);
    } catch (error) {
      if (error instanceof InvalidInput) return send(request, response, 400, { error: error.message });
      console.error(error);
      await send(request, response, 500, { error: "something went wrong" });
    }
  });
}

if (import.meta.main) {
  // Docker stops containers with SIGTERM, which Node ignores as a container's main process.
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
  const sql = connect();
  await waitForMigrations(sql);
  createCollectorApi(sql).listen(4001, () => console.log("collector-api: listening"));
}
