import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import type { Advisory } from "../../backend/src/shared/advisory.ts";
import { rebuildReleaseNews, rebuildVulnerabilities } from "../../backend/src/collector/alerts.ts";
import { createApi } from "../../backend/src/api/api.ts";
import { connect, migrate } from "../../backend/src/shared/db.ts";
import { parseCveRecord } from "../../backend/src/collector/sources/cve-record.ts";
import { saveAdvisories } from "../../backend/src/collector/store.ts";
import { daysAgo } from "../../backend/src/shared/dates.ts";
import { cveRecord, postgres } from "./helpers.ts";

// Which alerts a stack gets, asked through the API on a real database.

const sql = connect();
const api = createApi(sql);
let address = "";

const vulnerability = (id: number, published: string, score: number | null, ...affected: object[]): Advisory =>
  parseCveRecord(
    cveRecord(
      `CVE-2026-${id}`,
      {
        title: `Flaw ${id}`,
        affected: affected as [],
        ...(score && { metrics: [{ cvssV3_1: { baseScore: score } }] }),
      },
      { datePublished: `${published}T10:00:00Z` },
    ),
  )!;
const before184 = postgres();
const unclear = postgres([{ version: "see advisory", status: "affected" }]);
const twoLines = postgres([
  { version: "18", lessThan: "18.4", status: "affected" },
  { version: "17", lessThan: "17.10", status: "affected" },
]);
const redis = {
  vendor: "redis",
  product: "redis",
  versions: [{ version: "8.0.0", lessThan: "8.0.5", status: "affected" }],
};

async function save(...advisories: Advisory[]) {
  await rebuildVulnerabilities(sql, await saveAdvisories(sql, advisories));
}

before(async () => {
  assert.equal((await sql`select current_database() as name`)[0].name, "stackpager_test");
  await sql.unsafe("drop schema public cascade; create schema public");
  await migrate(sql);
  await save(
    vulnerability(1, daysAgo(2), 9.8, before184),
    vulnerability(2, daysAgo(3), 5, before184),
    vulnerability(3, daysAgo(4), null, before184),
    vulnerability(4, daysAgo(5), 7.5, unclear),
    vulnerability(5, daysAgo(100), 7.5, unclear),
    vulnerability(6, daysAgo(100), 8, twoLines),
    vulnerability(7, daysAgo(6), 7, redis),
  );
  await sql`insert into release_lines ${sql([
    {
      tool_id: "postgresql",
      name: "13",
      label: "PostgreSQL 13",
      released: "2020-09-24",
      support_ends: daysAgo(400),
      latest: "13.23",
      link: "https://endoflife.date/postgresql",
    },
    {
      tool_id: "postgresql",
      name: "19",
      label: "PostgreSQL 19",
      released: daysAgo(1),
      support_ends: null,
      latest: "19.0",
      link: "https://endoflife.date/postgresql",
    },
  ])}`;
  await rebuildReleaseNews(sql);
  api.listen(0);
  await once(api, "listening");
  address = `http://localhost:${(api.address() as AddressInfo).port}`;
});
after(async () => {
  api.close();
  await sql.end();
});

async function ask(question: string, body: unknown) {
  const response = await fetch(`${address}/match/${question}`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as any };
}
const stack = (version: string, changes: object = {}) => ({
  id: "shop",
  tools: [{ id: "postgresql", version, since: daysAgo(30) }],
  minSeverity: "high",
  news: ["end-of-life"],
  ...changes,
});
async function ids(...stacks: object[]) {
  const { status, body } = await ask("alerts", { stacks });
  assert.equal(status, 200, JSON.stringify(body));
  return body.alerts.map((alert: any) => alert.id);
}

test("shows what affects a version however old it is, and hides what doesn't", async () => {
  // 6 is from before the tool was added, but it's known to affect 18.3. 5 is just as old, and unclear.
  assert.deepEqual(await ids(stack("18.3")), ["cve-2026-1", "cve-2026-4", "cve-2026-6"]);
  assert.deepEqual(await ids(stack("18.4")), ["cve-2026-4"]);
  assert.deepEqual(await ids(stack("13.2")), ["cve-2026-4", "postgresql-13-end-of-life"]);
});

test("without a version, only what came out since the tool was added is shown", async () => {
  assert.deepEqual(await ids(stack("")), ["cve-2026-1", "cve-2026-4"]);
  const longer = await ids(stack("", { tools: [{ id: "postgresql", since: daysAgo(101) }] }));
  assert.deepEqual(longer, ["cve-2026-1", "cve-2026-4", "cve-2026-6", "cve-2026-5"]);
});

test("follows the stack's settings", async () => {
  const everything = await ids(stack("18.3", { minSeverity: "low", news: ["release"] }));
  assert.deepEqual(everything, [
    "postgresql-19-release",
    "cve-2026-1",
    "cve-2026-2",
    "cve-2026-3",
    "cve-2026-4",
    "cve-2026-6",
  ]);
  // 3 has no score, so it only counts as "everything".
  assert.ok(!(await ids(stack("18.3", { minSeverity: "medium" }))).includes("cve-2026-3"));
  assert.deepEqual(await ids(stack("18.3", { minSeverity: "critical", news: [] })), ["cve-2026-1"]);
});

test("merges stacks, and respects the limit", async () => {
  const stacks = [
    stack("18.3", { handled: ["cve-2026-1"] }),
    stack("17.2", { id: "reports", handled: ["cve-2026-4"] }),
    stack("", { id: "cache", tools: [{ id: "redis", version: "8.0.1", since: daysAgo(30) }] }),
  ];
  const { body } = await ask("alerts", { stacks, status: "all", limit: 2 });
  assert.deepEqual(body.counts.status, { open: 3, handled: 1, all: 4 });
  assert.equal(body.alerts.length, 2);
  const all = (await ask("alerts", { stacks, status: "all" })).body.alerts;
  const find = (id: string) => all.find((alert: any) => alert.id === id);
  assert.equal(find("cve-2026-1").open, false);
  assert.deepEqual([find("cve-2026-4").stacks, find("cve-2026-4").open], [["shop", "reports"], true]);
  // Each stack needs another upgrade here, so it names both.
  assert.equal(find("cve-2026-6").action, "Upgrade to 18.4 or 17.10");
  assert.equal(
    (await ask("alerts", { stacks: stacks.slice(0, 1), status: "all" })).body.alerts.at(-1).action,
    "Upgrade to 18.4",
  );
});

test("filters by status, type, severity, tool and date", async () => {
  const stacks = [
    stack("18.3", { minSeverity: "low", news: ["end-of-life", "release"], handled: ["cve-2026-2"] }),
    stack("", { id: "cache", tools: [{ id: "redis", version: "8.0.1" }], minSeverity: "low" }),
  ];
  const find = async (query: object) => {
    const { status, body } = await ask("alerts", { stacks, ...query });
    assert.equal(status, 200, JSON.stringify(body));
    return body.alerts.map(({ id }: { id: string }) => id.replace("cve-2026-", ""));
  };
  assert.deepEqual(await find({}), ["postgresql-19-release", "1", "3", "4", "7", "6"]);
  assert.deepEqual(await find({ status: "handled" }), ["2"]);
  assert.deepEqual(await find({ kinds: ["release", "incident"] }), ["postgresql-19-release"]);
  assert.deepEqual(await find({ severities: ["critical", "unrated"] }), ["1", "3"]);
  assert.deepEqual(await find({ tools: ["redis"] }), ["7"]);
  // The first day counts.
  assert.deepEqual(await find({ since: daysAgo(4) }), ["postgresql-19-release", "1", "3"]);
  // Together they narrow things down.
  assert.deepEqual(await find({ severities: ["high"], tools: ["postgresql"], since: daysAgo(30) }), ["4"]);
  assert.deepEqual(await find({ kinds: ["release"], severities: ["high"] }), [], "news has no severity");
});

test("counts what each choice would give, with the other filters as they are", async () => {
  const stacks = [
    stack("18.3", { minSeverity: "low", news: ["release"], handled: ["cve-2026-2"] }),
    stack("", { id: "cache", tools: [{ id: "redis", version: "8.0.1" }] }),
  ];
  const count = async (query: object) => (await ask("alerts", { stacks, ...query })).body.counts;
  const all = await count({});
  assert.deepEqual(all.status, { open: 6, handled: 1, all: 7 });
  assert.deepEqual(all.kinds, { vulnerability: 5, "end-of-life": 0, release: 1, incident: 0 });
  assert.deepEqual(all.severities, { critical: 1, high: 3, medium: 0, low: 0, unrated: 1 });
  assert.deepEqual(all.tools, { postgresql: 5, redis: 1 });

  const critical = await count({ severities: ["critical"], status: "all" });
  assert.deepEqual(critical.status, { open: 1, handled: 0, all: 1 });
  assert.deepEqual(critical.tools, { postgresql: 1, redis: 0 });
  assert.deepEqual(critical.severities, { critical: 1, high: 3, medium: 1, low: 0, unrated: 1 });
  assert.deepEqual((await count({ since: daysAgo(5) })).severities.high, 1);
});

test("sorts by date and by severity", async () => {
  const everything = stack("18.3", { minSeverity: "low", news: ["release"] });
  const order = async (sort: string) =>
    (await ask("alerts", { stacks: [everything], sort })).body.alerts.map(({ id }: { id: string }) =>
      id.replace("cve-2026-", ""),
    );
  assert.deepEqual(await order("newest"), ["postgresql-19-release", "1", "2", "3", "4", "6"]);
  assert.deepEqual(await order("oldest"), ["6", "4", "3", "2", "1", "postgresql-19-release"]);
  // 6 has a higher score than 4. After the rated ones come 3, which has no score, and then news.
  assert.deepEqual(await order("severity"), ["1", "6", "4", "2", "3", "postgresql-19-release"]);
});

test("leaves out everything from before the stack's own start", async () => {
  const news = { minSeverity: "low", news: ["end-of-life", "release"] };
  const ids = async (since: string, version = "18.3") =>
    (await ask("alerts", { stacks: [stack(version, { ...news, since })] })).body.alerts.map(({ id }: { id: string }) =>
      id.replace("cve-2026-", ""),
    );
  // The first day counts, and it doesn't matter that the version is affected.
  assert.deepEqual(await ids(daysAgo(3)), ["postgresql-19-release", "1", "2"]);
  assert.deepEqual(await ids(daysAgo(2)), ["postgresql-19-release", "1"]);
  assert.deepEqual(await ids(daysAgo(0)), []);
  assert.deepEqual(await ids(daysAgo(7), "13.0"), ["postgresql-19-release", "4"], "support ended long before");

  const recent = stack("18.3", { since: daysAgo(4) });
  const { body } = await ask("summary", { stacks: [recent, stack("18.3", { id: "calm", since: daysAgo(1) })] });
  const { shop, calm } = body.stacks;
  assert.deepEqual([shop.open, shop.openVulnerabilities, shop.worst], [1, 1, "critical"]);
  assert.deepEqual([calm.open, calm.openVulnerabilities, calm.worst], [0, 0, null]);
  assert.deepEqual(
    body.latest.map((alert: any) => [alert.id, alert.stacks]),
    [["cve-2026-1", ["shop"]]],
  );
  // The history still has the whole year.
  const total = calm.months.reduce(
    (sum: number, { severities }: any) => sum + severities.critical + severities.high,
    0,
  );
  assert.equal(total, 4);
});

test("sums up each stack, with its history by month", async () => {
  const { body } = await ask("summary", {
    stacks: [
      stack("18.3"),
      stack("18.4", { id: "off", paused: true }),
      stack("18.4", { id: "done", handled: ["cve-2026-4"] }),
    ],
  });
  const { shop, off, done } = body.stacks;
  assert.deepEqual([shop.open, shop.openVulnerabilities, shop.worst], [3, 3, "critical"]);
  assert.deepEqual([done.open, done.worst], [0, null]);
  assert.equal(off.open, 1);

  const months = shop.months.map(({ month }: { month: string }) => month);
  assert.equal(new Set(months).size, 12);
  assert.deepEqual(months, months.toSorted());
  assert.equal(months.at(-1), daysAgo(0).slice(0, 7));
  // Which month each one falls in depends on today.
  const count = (months: any[], severity: string, days: number) =>
    months.find(({ month }) => month === daysAgo(days).slice(0, 7)).severities[severity];
  const total = (months: any[], severity: string) => months.reduce((sum, month) => sum + month.severities[severity], 0);
  assert.deepEqual([count(shop.months, "critical", 2), total(shop.months, "critical")], [1, 1]);
  // Flaw 5 may not apply, and is too old for an alert, but it's part of the history.
  assert.deepEqual([count(shop.months, "high", 100), total(shop.months, "high")], [2, 3]);
  assert.equal(total(shop.months, "medium"), 0, "left out by the stack's settings");
  // Handled alerts stay in the history.
  assert.equal(count(done.months, "high", 5), 1);
  assert.deepEqual(
    body.latest.map((alert: any) => alert.id),
    ["cve-2026-1", "cve-2026-4", "cve-2026-6"],
  );
  assert.equal(body.status.ok, false, "no source has been checked here");
});

test("explains why a stack is alerted or not", async () => {
  const explain = async (alert: string, ...stacks: object[]) => (await ask("alert", { stacks, alert })).body.stacks;
  const reasons = async (alert: string, entry: object) => {
    const [result] = await explain(alert, entry);
    return [result.alerted, result.tools[0].answer, result.tools[0].reason];
  };
  assert.deepEqual(await reasons("CVE-2026-1", stack("18.3")), [true, "yes", null]);
  assert.deepEqual(await reasons("cve-2026-1", stack("18.4")), [false, "no", "version"]);
  assert.deepEqual(await reasons("cve-2026-2", stack("18.3")), [false, "yes", "severity"]);
  assert.deepEqual(await reasons("cve-2026-3", stack("18.3")), [false, "yes", "unrated"]);
  assert.deepEqual(await reasons("cve-2026-5", stack("18.3")), [false, "unknown", "old"]);
  assert.deepEqual(await reasons("cve-2026-6", stack("18.3", { since: daysAgo(7) })), [false, "yes", "before"]);
  assert.deepEqual(await reasons("cve-2026-6", stack("18.4", { since: daysAgo(7) })), [false, "no", "version"]);
  assert.deepEqual(await reasons("postgresql-19-release", stack("")), [false, "unknown", "news"]);
  assert.deepEqual(await explain("cve-2026-7", stack("18.3")), [], "doesn't use Redis");
  assert.equal((await ask("alert", { stacks: [], alert: "cve-2026-99" })).status, 404);
});

test("notices new data", async () => {
  const query = stack("18.3", { minSeverity: "critical" });
  assert.deepEqual(await ids(query), ["cve-2026-1"]);
  await save(vulnerability(8, daysAgo(0), 9.9, before184));
  await sql`insert into sources (name, checked_at, succeeded_at) values ('cve', now(), now())
    on conflict (name) do update set checked_at = now()`;
  assert.deepEqual(await ids(query), ["cve-2026-8", "cve-2026-1"]);
});

test("turns away bad input", async () => {
  const bad: [string, unknown][] = [
    ["not JSON", "{oops"],
    ["no stacks", {}],
    ["null", "null"],
    ["unknown tool", { stacks: [stack("", { tools: [{ id: "nope" }] })] }],
    ["a name every object has", { stacks: [stack("", { tools: [{ id: "constructor" }] })] }],
    ["severity", { stacks: [stack("", { minSeverity: "huge" })] }],
    ["news", { stacks: [stack("", { news: ["gossip"] })] }],
    ["long version", { stacks: [stack("1".repeat(61))] }],
    ["date", { stacks: [stack("", { tools: [{ id: "redis", since: "yesterday" }] })] }],
    ["the stack's date", { stacks: [stack("", { since: "yesterday" })] }],
    ["too many stacks", { stacks: Array(101).fill(stack("")) }],
  ];
  for (const [name, body] of bad) assert.equal((await ask("summary", body)).status, 400, name);
  for (const query of [
    { status: "secret" },
    { sort: "constructor" },
    { sort: ["newest"] },
    { since: "last month" },
    { kinds: ["gossip"] },
    { kinds: "vulnerability" },
    { severities: ["high", null] },
    { tools: ["nope"] },
    { limit: 5000 },
  ]) {
    assert.equal((await ask("alerts", { stacks: [], ...query })).status, 400, JSON.stringify(query));
  }
  assert.equal((await ask("other", { stacks: [] })).status, 405);
  assert.equal((await fetch(`${address}/match/summary`)).status, 405);
  // A strange version is fine. It just can't be compared.
  assert.deepEqual(await ids(stack("latest")), await ids(stack("")));
});
