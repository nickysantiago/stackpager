import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { daysAgo } from "../../backend/src/dates.ts";

// Stands in for the collector's API, so the app's API can be tested without the
// collector and its database. tests/contract checks that the real one gives the
// same answers about the same alerts.

export type FakeAlert = {
  id: string;
  kind: "vulnerability" | "end-of-life" | "release";
  title: string;
  summary: string;
  severity: string | null;
  cvss: number | null;
  published: string;
  tool: string;
  /** What to do, for each version that's affected. */
  affected: Record<string, string>;
  safe: string[];
  /** What to do when it isn't clear, as with every version that isn't in either list. */
  otherwise: string;
};

const NO_FIX = "No fixed version is listed yet, so check the advisory";

export function vulnerability(
  number: number,
  published: string,
  cvss: number | null,
  severity: string | null,
  versions: Pick<FakeAlert, "affected" | "safe" | "otherwise">,
  tool = "postgresql",
): FakeAlert {
  return {
    id: `cve-2026-${number}`,
    kind: "vulnerability",
    title: `Flaw ${number}`,
    summary: "A flaw. More text.",
    severity,
    cvss,
    published,
    tool,
    ...versions,
  };
}
/** Fixed in 18.4, and never in an older line. */
export const before184 = {
  affected: { "18.3": "Upgrade to 18.4" },
  safe: ["18.4", "17.2", "13.2", "13.0"],
  otherwise: "Upgrade to 18.4",
};
const unclear = { affected: {}, safe: [], otherwise: NO_FIX };
const twoLines = {
  affected: { "18.3": "Upgrade to 18.4", "17.2": "Upgrade to 17.10" },
  safe: ["18.4", "13.2", "13.0"],
  otherwise: "Upgrade to 18.4 or 17.10",
};
const redis = { affected: { "8.0.1": "Upgrade to 8.0.5" }, safe: [], otherwise: "Upgrade to 8.0.5" };
const every = (action: string, ...versions: string[]) =>
  Object.fromEntries(versions.map((version) => [version, action]));

/** The same alerts as in tests/collector/seed.ts. */
export const alerts: FakeAlert[] = [
  vulnerability(1, daysAgo(2), 9.8, "critical", before184),
  vulnerability(2, daysAgo(3), 5, "medium", before184),
  vulnerability(3, daysAgo(4), null, null, before184),
  vulnerability(4, daysAgo(5), 7.5, "high", unclear),
  vulnerability(5, daysAgo(100), 7.5, "high", unclear),
  vulnerability(6, daysAgo(100), 8, "high", twoLines),
  vulnerability(7, daysAgo(6), 7, "high", redis, "redis"),
  {
    id: "postgresql-13-end-of-life",
    kind: "end-of-life",
    title: "PostgreSQL 13 is no longer supported",
    summary: "Support ended",
    severity: null,
    cvss: null,
    published: daysAgo(400),
    tool: "postgresql",
    affected: every("Move to a supported version", "13.2", "13.0"),
    safe: ["18.3", "18.4", "17.2"],
    otherwise: "Move to a supported version",
  },
  {
    id: "postgresql-19-release",
    kind: "release",
    title: "PostgreSQL 19 released",
    summary: "PostgreSQL 19 came out",
    severity: null,
    cvss: null,
    published: daysAgo(1),
    tool: "postgresql",
    affected: every("Read the release notes before upgrading", "18.3", "18.4", "17.2", "13.2", "13.0"),
    safe: [],
    otherwise: "Read the release notes before upgrading",
  },
];

function judge({ affected, safe, otherwise }: FakeAlert, version: string) {
  if (Object.hasOwn(affected, version)) return { answer: "yes", action: affected[version] };
  return safe.includes(version) ? { answer: "no", action: NO_FIX } : { answer: "unknown", action: otherwise };
}

const newestFirst = (a: FakeAlert, b: FakeAlert) => b.published.localeCompare(a.published) || b.id.localeCompare(a.id);

export async function startFakeCollector() {
  const state = {
    alerts: [...alerts],
    dataVersion: 1,
    /** A proxy or a crash can do any of these. */
    mode: "up" as "up" | "down" | "hanging" | "broken",
    /** How long each answer takes, in milliseconds. */
    delay: 0,
    /** Every request so far. */
    asked: [] as string[],
    /** The most requests there were at the same time. */
    busiest: 0,
  };
  let busy = 0;
  const started = new Date().toISOString();

  const listed = ({ id, kind, title, severity, cvss, published }: FakeAlert) => ({
    id,
    kind,
    title,
    cve: kind === "vulnerability" ? id.toUpperCase() : null,
    severity,
    cvss,
    published,
  });

  function answer(url: URL, body: string): object | null {
    const query = url.searchParams;
    const sorted = state.alerts.toSorted(newestFirst);
    if (url.pathname === "/v1/status") {
      return {
        ok: true,
        sources: [{ name: "cve", label: "CVE list", checked: started, succeeded: started, late: false, error: null }],
      };
    }
    if (url.pathname === "/v1/tools")
      return { tools: ["postgresql", "redis", "linux"].map((id) => ({ id, vulnerabilities: true, support: true })) };
    if (url.pathname === "/v1/summaries") {
      const { ids } = JSON.parse(body) as { ids: string[] };
      const found = sorted.filter(({ id }) => ids.includes(id));
      return { summaries: Object.fromEntries(found.map(({ id, summary }) => [id, summary])) };
    }
    if (url.pathname === "/v1/alerts") {
      if (query.get("tools") === "nope") throw new Error("unknown tools: nope");
      const found = sorted.filter(({ tool }) => !query.has("tools") || query.get("tools")!.split(",").includes(tool));
      return { total: found.length, alerts: found.slice(0, Number(query.get("limit") ?? 50)).map(listed) };
    }
    const tool = /^\/v1\/tools\/([^/]+)\/alerts$/.exec(url.pathname)?.[1];
    if (tool) {
      const about = sorted.filter((alert) => alert.tool === tool);
      const judged = about.map((alert) => ({
        ...listed(alert),
        exploited: false,
        ...judge(alert, query.get("version") ?? ""),
      }));
      return { alerts: judged.filter((alert) => alert.answer !== "no") };
    }
    const alert = sorted.find(({ id }) => url.pathname === `/v1/alerts/${id}`);
    if (!alert) return null;
    const details = { ...listed(alert), tools: [{ id: alert.tool, action: alert.otherwise, affected: [] }] };
    const versions = query
      .get("versions")
      ?.split(",")
      .flatMap((entry) => {
        const [, tool, version] = /^([^@]+)@(.*)$/s.exec(entry)!;
        const decoded = decodeURIComponent(version);
        return tool === alert.tool ? [{ tool, version: decoded, ...judge(alert, decoded) }] : [];
      });
    return versions ? { ...details, versions } : details;
  }

  const server = createServer(async (request, response) => {
    state.asked.push(request.url!);
    state.busiest = Math.max(state.busiest, ++busy);
    response.on("close", () => busy--);
    if (state.mode === "down") return void request.socket.destroy();
    if (state.mode === "hanging") return;
    const send = (status: number, body: object) =>
      response.writeHead(status, { "data-version": state.dataVersion }).end(JSON.stringify(body));
    if (state.mode === "broken") return void send(500, { error: "something went wrong" });
    let body = "";
    for await (const chunk of request) body += chunk;
    await sleep(state.delay);
    try {
      const found = answer(new URL(request.url!, "http://localhost"), body);
      send(found ? 200 : 404, found ?? { error: "not found" });
    } catch (error) {
      send(400, { error: (error as Error).message });
    }
  });

  return Object.assign(state, {
    address: await listen(server),
    /** Adds alerts, or replaces the ones with the same id. */
    save(...changed: FakeAlert[]) {
      const ids = new Set(changed.map(({ id }) => id));
      state.alerts = [...state.alerts.filter(({ id }) => !ids.has(id)), ...changed];
      state.dataVersion++;
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  });
}
export type FakeCollector = Awaited<ReturnType<typeof startFakeCollector>>;

/** Starts a server on any free port, and returns its address. */
export async function listen(server: Server) {
  server.listen(0);
  await once(server, "listening");
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}
