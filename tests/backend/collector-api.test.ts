import assert from "node:assert/strict";
import { once } from "node:events";
import { get as httpGet, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { buffer } from "node:stream/consumers";
import { after, before, test } from "node:test";
import { gunzipSync } from "node:zlib";
import { createApi } from "../../backend/src/api/api.ts";
import { createCollectorApi } from "../../backend/src/collector/api.ts";
import { daysAgo } from "../../backend/src/shared/dates.ts";
import { connect, migrate, waitForMigrations } from "../../backend/src/shared/db.ts";
import { before184, save, seed, vulnerability } from "./seed.ts";

// The collector's API on a real database. Whatever the app's API answers today,
// it has to be able to answer from this one, so the two are also compared.

const sql = connect();
// The collector's API gets a login that can't change anything, so it can't come to need more.
const readerUrl = new URL(process.env.DATABASE_URL!);
readerUrl.username = readerUrl.password = "collector_api_test";
const reader = connect(readerUrl.href);
const collectorApi = createCollectorApi(reader);
const appApi = createApi(sql);
const addresses = new Map<Server, string>();

before(async () => {
  assert.equal((await sql`select current_database() as name`)[0].name, "stackpager_test");
  await sql.unsafe("drop schema public cascade; create schema public");
  await migrate(sql);
  await seed(sql);
  await save(sql, {
    ...vulnerability(9, daysAgo(8), 6, before184),
    description: `Long. ${"é".repeat(1000)}`,
  });
  await sql`insert into exploited values ('CVE-2026-1', ${daysAgo(1)}, true)`;
  await sql`insert into epss values ('CVE-2026-1', 0.5, 0.99)`;
  await sql`insert into sources (name, checked_at, succeeded_at, cursor) values ('epss', now(), now(), '{"date": "2026-12-20"}')`;
  await sql.unsafe(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'collector_api_test') then
        create role collector_api_test login password 'collector_api_test';
      end if;
    end $$;
    grant usage on schema public to collector_api_test;
    grant select on all tables in schema public to collector_api_test;`);
  for (const server of [collectorApi, appApi]) {
    server.listen(0);
    await once(server, "listening");
    addresses.set(server, `http://localhost:${(server.address() as AddressInfo).port}`);
  }
});
after(async () => {
  collectorApi.close();
  appApi.close();
  await reader.end();
  await sql.end();
});

async function ask(server: Server, path: string, body?: unknown) {
  const response = await fetch(
    addresses.get(server)! + path,
    body ? { method: "POST", body: JSON.stringify(body) } : {},
  );
  return { status: response.status, headers: response.headers, body: (await response.json()) as any };
}
const collector = (path: string, body?: unknown) => ask(collectorApi, path, body);
const app = (path: string, body?: unknown) => ask(appApi, path, body);

const alertsOf = async (tool: string, version: string) => {
  const { status, body } = await collector(`/v1/tools/${tool}/alerts?${new URLSearchParams({ version })}`);
  assert.equal(status, 200, JSON.stringify(body));
  return body.alerts as any[];
};
const shortIds = (alerts: any[]) => alerts.map(({ id }) => id.replace("cve-2026-", ""));

// Each kind of answer: none given, affected, fixed, another line, only part of a version, and nothing to compare.
const versions = {
  postgresql: ["", "18.3", "18.4", "13.2", "17.2", "18", "latest", "18.3, on Debian"],
  redis: ["", "8.0.1", "8.0.5"],
  linux: ["6.12"],
};
const picked = Object.entries(versions).flatMap(([tool, list]) => list.map((version) => ({ tool, version })));

test("lists a tool's alerts, without the ones a version is safe from", async () => {
  assert.deepEqual(shortIds(await alertsOf("postgresql", "18.3")), [
    "postgresql-19-release",
    "1",
    "2",
    "3",
    "4",
    "9",
    "6",
    "5",
  ]);
  const fixed = await alertsOf("postgresql", "18.4");
  assert.deepEqual(shortIds(fixed), ["postgresql-19-release", "4", "5"]);
  assert.deepEqual(new Set(fixed.map(({ answer }) => answer)), new Set(["yes", "unknown"]));
  assert.deepEqual(shortIds(await alertsOf("redis", "8.0.5")), []);

  const [, first] = await alertsOf("postgresql", "18.3");
  assert.deepEqual(first, {
    id: "cve-2026-1",
    kind: "vulnerability",
    title: "Flaw 1",
    cve: "CVE-2026-1",
    severity: "critical",
    cvss: 9.8,
    published: daysAgo(2),
    exploited: true,
    answer: "yes",
    action: "Upgrade to 18.4",
  });
});

test("without a version, every alert about the tool is there and may apply", async () => {
  const [{ total }] = await sql`select count(*)::int as total from alert_tools where tool_id = 'postgresql'`;
  for (const path of ["/v1/tools/postgresql/alerts", "/v1/tools/postgresql/alerts?version=%20"]) {
    const { alerts } = (await collector(path)).body;
    assert.equal(alerts.length, total, path);
    assert.ok(
      alerts.every(({ answer }: any) => answer === "unknown"),
      path,
    );
  }
});

test("has everything the app's API needs to list a stack's alerts", async () => {
  for (const { tool, version } of picked) {
    // A stack without rules of its own gets whatever the collector doesn't rule out.
    const stack = {
      id: "all",
      tools: [{ id: tool, version }],
      minSeverity: "low",
      news: ["end-of-life", "release", "incident"],
    };
    const expected = (await app("/match/alerts", { stacks: [stack], status: "all", limit: 1000 })).body.alerts;
    const alerts = await alertsOf(tool, version);
    const { summaries } = (await collector("/v1/summaries", { ids: alerts.map(({ id }) => id) })).body;
    assert.deepEqual(
      alerts.map(({ answer: _, ...alert }) => ({ ...alert, summary: summaries[alert.id] })),
      expected.map(({ toolIds: _, stacks: __, open: ___, ...alert }: any) => alert),
      `${tool} ${version}`,
    );
  }
});

test("says what one alert means for each version", async () => {
  const stacks = picked.map(({ tool, version }) => ({
    id: `${tool} ${version}`,
    tools: [{ id: tool, version }],
    minSeverity: "low",
    news: ["end-of-life", "release"],
  }));
  const query = new URLSearchParams({
    versions: picked.map(({ tool, version }) => `${tool}@${encodeURIComponent(version)}`).join(","),
  });
  for (const id of ["cve-2026-1", "cve-2026-4", "cve-2026-6", "cve-2026-7", "postgresql-13-end-of-life"]) {
    const expected = (await app("/match/alert", { stacks, alert: id })).body.stacks.flatMap(({ tools }: any) => tools);
    assert.ok(expected.length > 0, id);
    assert.deepEqual(
      (await collector(`/v1/alerts/${id}?${query}`)).body.versions,
      expected.map(({ id: tool, version, answer, action }: any) => ({ tool, version, answer, action })),
      id,
    );
  }

  // The way people would write it by hand. Redis isn't affected by this one, so it's left out.
  const { body } = await collector(
    "/v1/alerts/CVE-2026-6?versions=postgresql@17.2,postgresql@18.4,redis@8.0.1,postgresql@",
  );
  assert.deepEqual(body.versions, [
    { tool: "postgresql", version: "17.2", answer: "yes", action: "Upgrade to 17.10" },
    {
      tool: "postgresql",
      version: "18.4",
      answer: "no",
      action: "No fixed version is listed yet, so check the advisory",
    },
    { tool: "postgresql", version: "", answer: "unknown", action: "Upgrade to 18.4 or 17.10" },
  ]);
  assert.equal(body.title, "Flaw 6");
});

test("gives the same lists, details and status as the app's API", async () => {
  for (const path of [
    "/status",
    "/tools",
    "/alerts",
    "/alerts?tools=postgresql&limit=6",
    "/alerts?tools=redis,postgresql&kind=vulnerability&severity=high&limit=2&offset=1",
    `/alerts?since=${daysAgo(5)}`,
    "/alerts?exploited",
    "/alerts?tools=nope",
    "/alerts/cve-2026-1",
    "/alerts/postgresql-19-release",
    "/alerts/nope",
  ]) {
    const [ours, theirs] = [await collector(`/v1${path}`), await app(path)];
    assert.deepEqual([ours.status, ours.body], [theirs.status, theirs.body], path);
  }
  const { body } = await collector("/v1/alerts/cve-2026-1");
  assert.deepEqual(body.epss, { probability: 0.5, percentile: 0.99, date: "2026-12-20" });
  assert.deepEqual(body.exploited, { since: daysAgo(1), ransomware: true });
  assert.equal(body.versions, undefined, "only there when asked for");
});

test("sends the start of up to 1,000 descriptions", async () => {
  const ids = ["cve-2026-9", "postgresql-19-release", "cve-2026-404"];
  const { summaries } = (await collector("/v1/summaries", { ids })).body;
  assert.deepEqual(Object.keys(summaries).sort(), ids.slice(0, 2));
  assert.equal(summaries["cve-2026-9"], `Long. ${"é".repeat(594)}`);
  assert.deepEqual((await collector("/v1/summaries", { ids: [] })).body, { summaries: {} });
  const many = (count: number) => ({ ids: Array.from({ length: count }, (_, i) => `cve-2026-${i}`) });
  assert.equal(Object.keys((await collector("/v1/summaries", many(1000))).body.summaries).length, 8);
  assert.equal((await collector("/v1/summaries", many(1001))).status, 400);
});

test("every answer says which data it came from", async () => {
  const [{ version }] = await sql`select version from data_version`;
  assert.deepEqual((await collector("/v1/version")).body, { dataVersion: version });
  for (const [path, body] of [
    ["/v1/version"],
    ["/v1/status"],
    ["/v1/tools"],
    ["/v1/tools/redis/alerts"],
    ["/v1/summaries", { ids: [] }],
    ["/v1/alerts"],
    ["/v1/alerts/cve-2026-1"],
    // "There's no such alert" is only true until more data comes in.
    ["/v1/alerts/cve-2026-404"],
  ] as [string, unknown?][]) {
    assert.equal((await collector(path, body)).headers.get("data-version"), String(version), path);
  }
});

test("compresses answers for whoever can read that", async () => {
  // fetch would unpack the answer by itself.
  const raw = async (headers: Record<string, string>) => {
    const request = httpGet(`${addresses.get(collectorApi)}/v1/tools/postgresql/alerts`, { headers });
    const [response] = (await once(request, "response")) as [IncomingMessage];
    return { encoding: response.headers["content-encoding"], content: await buffer(response) };
  };
  const [plain, zipped] = [await raw({}), await raw({ "accept-encoding": "gzip, deflate" })];
  assert.equal(plain.encoding, undefined);
  assert.equal(zipped.encoding, "gzip");
  assert.ok(zipped.content.length < plain.content.length / 2);
  assert.equal(gunzipSync(zipped.content).toString(), plain.content.toString());
});

test("turns away bad input", async () => {
  for (const path of [
    `/v1/tools/redis/alerts?version=${"1".repeat(61)}`,
    "/v1/alerts?severity=huge",
    "/v1/alerts?limit=1000",
    "/v1/alerts/cve-2026-1?versions=",
    "/v1/alerts/cve-2026-1?versions=18.3",
    "/v1/alerts/cve-2026-1?versions=nope@1",
    "/v1/alerts/cve-2026-1?versions=constructor@1",
    "/v1/alerts/cve-2026-1?versions=postgresql@18.3,",
    // A comma that wasn't encoded, and a percent sign that wasn't.
    "/v1/alerts/cve-2026-1?versions=postgresql@18.3,%20on%20Debian",
    "/v1/alerts/cve-2026-1?versions=postgresql@50%25",
    `/v1/alerts/cve-2026-1?versions=postgresql@${"1".repeat(61)}`,
  ]) {
    assert.equal((await collector(path)).status, 400, path);
  }
  for (const body of [{}, { ids: "cve-2026-1" }, { ids: [1] }, { ids: ["\0"] }, [], "text"])
    assert.equal((await collector("/v1/summaries", body)).status, 400, JSON.stringify(body));
  for (const path of [
    "/",
    "/v1",
    "/v2/version",
    // The app's API has these. This one only answers under its version.
    "/alerts",
    "/match/summary",
    "/v1/tools/nope/alerts",
    "/v1/tools/__proto__/alerts",
    "/v1/tools/redis",
    "/v1/alerts/'%20or%201=1",
  ]) {
    assert.equal((await collector(path)).status, 404, path);
  }
  assert.equal((await collector("/v1/alerts", {})).status, 405);
  assert.equal((await collector("/v1/summaries")).status, 405);
});

// Last, because it takes the tables away.
test("waits for the collector to create the tables", async () => {
  await sql.unsafe("drop schema public cascade; create schema public");
  let ready = false;
  const waiting = waitForMigrations(sql).then(() => (ready = true));
  await sql`create table migrations (name text primary key)`;
  await sql`insert into migrations values ('001_collector.sql')`;
  await new Promise((resolve) => setTimeout(resolve, 1_200));
  assert.equal(ready, false, "only some of them have run");
  await sql`drop table migrations`;
  await migrate(sql);
  await waiting;
});
