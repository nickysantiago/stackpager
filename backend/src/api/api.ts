import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { InvalidInput, readBody, wholeNumber } from "../shared/input.ts";
import { createCollector, Unavailable, type Collector } from "./collector.ts";
import { explainAlert, getToolIds, listMatches, readQuery, readStacks, summarize } from "./match.ts";

// The app's API. It decides which alerts each stack gets, and asks the
// collector's API for everything about the alerts themselves. Stacks are sent
// along with each request and never saved, because there's no sign-in yet to
// keep them private.

const ALERT_ID = /^[\w.-]{1,100}$/;

/** Questions about stacks. They're POST requests because a stack is too long for an address. */
async function match(collector: Collector, path: string, body: unknown): Promise<unknown> {
  if (typeof body !== "object" || body === null) throw new InvalidInput("send a JSON object");
  const { stacks: input, limit, alert, ...query } = body as Record<string, unknown>;
  const toolIds = await getToolIds(collector);
  const stacks = readStacks(input, toolIds);
  if (path === "/match/summary")
    return { ...(await summarize(collector, stacks)), status: await collector.getStatus() };
  if (path === "/match/alerts") {
    const count = wholeNumber(String(limit ?? 50), "limit", 50, 1000);
    return listMatches(collector, stacks, readQuery(query, toolIds), count);
  }
  const id = String(alert).toLowerCase();
  return ALERT_ID.test(id) ? explainAlert(collector, stacks, id) : null;
}

/** What the collector's API answers itself is passed on as it is. */
async function route(collector: Collector, url: URL): Promise<unknown> {
  if (url.pathname === "/health") return { ok: true };
  if (url.pathname === "/status") return collector.getStatus();
  if (url.pathname === "/tools") return collector.getTools();
  if (url.pathname === "/alerts") return collector.listAlerts(url.search);
  const id = /^\/alerts\/([^/]+)$/.exec(url.pathname)?.[1];
  return id && ALERT_ID.test(id) ? collector.getAlert(id.toLowerCase()) : null;
}

export function createApi(collector: Collector) {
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
        url &&
        (method === "POST"
          ? await match(collector, url.pathname, await readBody(request))
          : await route(collector, url));
      if (body) send(response, 200, body);
      else send(response, 404, { error: "not found" });
    } catch (error) {
      if (error instanceof InvalidInput) return send(response, 400, { error: error.message });
      if (error instanceof Unavailable) return send(response, 503, { error: error.message });
      console.error(error);
      send(response, 500, { error: "something went wrong" });
    }
  });
}

if (import.meta.main) {
  const url = process.env.COLLECTOR_API_URL;
  if (!url) throw new Error("COLLECTOR_API_URL is not set");
  const collector = createCollector(url);
  void collector.check();
  createApi(collector).listen(4000, () => console.log("api: listening"));
  // Docker stops containers with SIGTERM, which Node ignores as a container's main process.
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
}
