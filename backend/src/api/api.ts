import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { connect, migrate, type Sql } from "../shared/db.ts";
import { InvalidInput, readBody, wholeNumber } from "../shared/input.ts";
import { getAlert, getStatus, getTools, listAlerts } from "../shared/queries.ts";
import { explainAlert, listMatches, readQuery, readStacks, summarize } from "./match.ts";

// An API over public data. Stacks are sent along with each request and never
// saved, because there's no sign-in yet to keep them private.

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
