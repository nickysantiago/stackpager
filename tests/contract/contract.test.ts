import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApi } from "../../backend/src/api.ts";
import { createCollector, Unavailable, type Collector } from "../../backend/src/collector.ts";
import { InvalidInput } from "../../backend/src/input.ts";
import { rebuildVulnerabilities } from "../../collector/src/alerts.ts";
import { createCollectorApi } from "../../collector/src/api.ts";
import { daysAgo } from "../../collector/src/dates.ts";
import { connect, migrate } from "../../collector/src/db.ts";
import { alerts, listen, startFakeCollector, type FakeCollector } from "../backend/fake-collector.ts";
import { before184, save, seed, vulnerability } from "../collector/seed.ts";

// The app's API and the collector's API are tested apart from each other. This
// runs the app API's own code for asking the collector against the real one, so
// a change on either side that breaks the other fails here. It also checks that
// the stand-in of the backend's tests behaves like the real one.

const sql = connect();
const collectorApi = createCollectorApi(sql);
let fake: FakeCollector;
/** The app API's code, with the real collector's API and with the stand-in. */
let real: Collector;
let standIn: Collector;
const servers: ReturnType<typeof createApi>[] = [];
let realApp = "";
let standInApp = "";

before(async () => {
  // This test empties the database, so make sure it's the one meant for it.
  assert.equal((await sql`select current_database() as name`)[0].name, "stackpager_test");
  await sql.unsafe("drop schema public cascade; create schema public");
  await migrate(sql);
  await seed(sql);
  fake = await startFakeCollector();
  real = createCollector(await listen(collectorApi));
  standIn = createCollector(fake.address);
  await Promise.all([real.check(), standIn.check()]);
  servers.push(createApi(real), createApi(standIn));
  [realApp, standInApp] = [await listen(servers[0]), await listen(servers[1])];
});
after(async () => {
  for (const server of [...servers, collectorApi]) server.close();
  real.close();
  standIn.close();
  fake.close();
  await sql.end();
});

/** Every version that the stand-in knows, no version, and one that can't be compared. */
const versions = [
  ...["", "18.3", "18.4", "17.2", "13.2", "13.0", "latest"].map((version) => ({ tool: "postgresql", version })),
  ...["", "8.0.1"].map((version) => ({ tool: "redis", version })),
  { tool: "linux", version: "6.12" },
];

test("lists the same alerts for each version as the stand-in", async () => {
  for (const { tool, version } of versions)
    assert.deepEqual(
      await real.getToolAlerts(tool, version),
      await standIn.getToolAlerts(tool, version),
      `${tool} ${version}`,
    );
});

test("says the same about each alert as the stand-in", async () => {
  for (const { id } of alerts) {
    const [{ tools, ...details }, { tools: expectedTools, ...expected }] = [
      (await real.getAlert(id))!,
      (await standIn.getAlert(id))!,
    ];
    // The real one has more to say, which is passed on to the app as it is.
    assert.deepEqual({ ...details, ...expected }, details, id);
    assert.deepEqual(
      tools.map((tool) => tool.id),
      expectedTools.map((tool) => tool.id),
      id,
    );
    // Nobody is told what to do about something that doesn't affect them.
    const verdicts = async (collector: Collector) =>
      (await collector.getVerdicts(id, versions)).map(({ action, ...rest }) =>
        rest.answer === "no" ? rest : { ...rest, action },
      );
    assert.deepEqual(await verdicts(real), await verdicts(standIn), id);
  }
});

test("sends the start of each description", async () => {
  const ids = alerts.map(({ id }) => id);
  const summaries = await real.getSummaries([...ids, "cve-2026-404"]);
  assert.equal(summaries.size, ids.length);
  // The stand-in only has the first words of release news, because the rest depends on the date.
  for (const [id, start] of await standIn.getSummaries(ids)) assert.ok(summaries.get(id)!.startsWith(start), id);
});

test("knows the stand-in's tools, and has an answer for each of its own", async () => {
  const [{ tools }, { tools: known }] = [await real.getTools(), await standIn.getTools()];
  for (const tool of known)
    assert.deepEqual(
      tools.find(({ id }) => id === tool.id),
      tool,
    );
  for (const { id } of tools) assert.ok(Array.isArray(await real.getToolAlerts(id, "1.0")), id);
});

test("reports each source in the same form as the stand-in", async () => {
  const [{ ok, sources }, expected] = [await real.getStatus(), await standIn.getStatus()];
  assert.equal(ok, false, "no source has been checked here");
  for (const source of sources) assert.deepEqual(Object.keys(source), Object.keys(expected.sources[0]));
});

test("gives stacks the same alerts as with the stand-in", async () => {
  const stack = (id: string, tools: Record<string, string>, changes: object = {}) => ({
    id,
    tools: Object.entries(tools).map(([tool, version]) => ({ id: tool, version, since: daysAgo(30) })),
    minSeverity: "low",
    news: ["end-of-life", "release"],
    ...changes,
  });
  const stacks = [
    stack("shop", { postgresql: "18.3", redis: "" }, { handled: ["cve-2026-1"] }),
    stack("reports", { postgresql: "17.2" }, { minSeverity: "high" }),
    stack("old", { postgresql: "13.2", linux: "6.12" }, { since: daysAgo(4) }),
    stack("unsure", { postgresql: "", redis: "8.0.1" }, { paused: true, news: [] }),
  ];
  const ask = async (address: string, question: string, body: object) => {
    const response = await fetch(`${address}/match/${question}`, { method: "POST", body: JSON.stringify(body) });
    assert.equal(response.status, 200);
    const { status, ...answer } = (await response.json()) as any;
    const list = answer.latest ?? answer.alerts;
    for (const alert of list ?? []) delete alert.summary;
    return { answer, size: (list ?? answer.stacks).length };
  };
  const questions: [string, object][] = [
    ["summary", { stacks }],
    ["alerts", { stacks, status: "all" }],
    ["alerts", { stacks, sort: "severity", severities: ["high", "critical"], tools: ["postgresql"] }],
    ...["cve-2026-1", "cve-2026-6", "cve-2026-7", "postgresql-13-end-of-life"].map((alert): [string, object] => [
      "alert",
      { stacks, alert },
    ]),
  ];
  for (const [question, body] of questions) {
    const answer = await ask(realApp, question, body);
    assert.ok(answer.size > 0);
    const expected = await ask(standInApp, question, body);
    // Same as above: what to do doesn't matter for a version that's safe.
    if (question === "alert")
      for (const { tools } of [...answer.answer.stacks, ...expected.answer.stacks].flat())
        for (const tool of tools) if (tool.answer === "no") delete tool.action;
    assert.deepEqual(answer, expected, JSON.stringify([question, body]).slice(0, 80));
  }
});

test("versions arrive the way people typed them", async () => {
  const typed = ["18.3, on Debian", "50% of 18.3", "18.3@home", "18.3 & 17,redis@8", "é".repeat(60), "🐘".repeat(30)];
  const wanted = typed.map((version) => ({ tool: "postgresql", version }));
  const verdicts = await real.getVerdicts("cve-2026-1", wanted);
  assert.deepEqual(
    verdicts.map(({ tool, version, answer }) => [tool, version, answer]),
    // The first number counts, so the second one is read as version 50.
    typed.map((version, i) => ["postgresql", version, ["yes", "no", "yes", "yes", "unknown", "unknown"][i]]),
  );
  for (const version of typed) assert.ok(Array.isArray(await real.getToolAlerts("postgresql", version)), version);
});

test("filters go through, and so does what's wrong with them", async () => {
  const list = async (search: string) => (await real.listAlerts(search)) as { total: number; alerts: { id: string }[] };
  const found = await list("?tools=redis,postgresql&kind=vulnerability&severity=high&limit=2&offset=1");
  assert.deepEqual([found.total, found.alerts.map(({ id }) => id)], [5, ["cve-2026-4", "cve-2026-7"]]);
  for (const [search, message] of [
    ["?severity=huge", /severity must be one of/],
    ["?tools=nope", /unknown tools: nope/],
  ] as const)
    await assert.rejects(list(search), (error) => error instanceof InvalidInput && message.test(error.message));
  await assert.rejects(real.getToolAlerts("nope", ""), InvalidInput);
  assert.equal(await real.getAlert("cve-2026-404"), null);
});

test("a trouble with the database isn't mistaken for no alerts", async () => {
  await sql`alter table alert_tools rename to hidden`;
  try {
    await assert.rejects(real.getToolAlerts("postgresql", "16.1"), Unavailable);
  } finally {
    await sql`alter table hidden rename to alert_tools`;
  }
});

// Last, because it changes the alerts.
test("new and withdrawn alerts are noticed at the next check", async () => {
  const ids = async () => (await real.getToolAlerts("postgresql", "18.3")).map(({ id }) => id);
  const earlier = await ids();
  await save(sql, vulnerability(8, daysAgo(0), 9.9, before184));
  assert.deepEqual(await ids(), earlier);
  await real.check();
  assert.deepEqual(await ids(), ["cve-2026-8", ...earlier]);

  assert.ok(await real.getAlert("cve-2026-8"));
  await sql`delete from advisories where id = 'CVE-2026-8'`;
  await rebuildVulnerabilities(sql, ["CVE-2026-8"]);
  await real.check();
  assert.equal(await real.getAlert("cve-2026-8"), null);
  assert.deepEqual(await ids(), earlier);
});
