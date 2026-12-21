import assert from "node:assert/strict";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import { createApi } from "../../backend/src/api/api.ts";
import { createCollector, type Collector } from "../../backend/src/api/collector.ts";
import { createCollectorApi } from "../../backend/src/collector/api.ts";
import { daysAgo } from "../../backend/src/shared/dates.ts";
import { connect, migrate } from "../../backend/src/collector/db.ts";
import { listen } from "./helpers.ts";
import { before184, save, seed, vulnerability } from "./seed.ts";

// How the app's API gets by when the collector's API is slow, goes down or comes
// back, and how it keeps from asking the same thing twice.

const sql = connect();
const collectorApi = createCollectorApi(sql);
/** Stands in front of the collector's API. */
let mode: "up" | "down" | "hanging" | "broken" = "up";
let delay = 0;
let asked: string[] = [];
let busiest = 0;
let busy = 0;
const gate = createServer(async (request, response) => {
  asked.push(decodeURIComponent(request.url!));
  busiest = Math.max(busiest, ++busy);
  response.on("close", () => busy--);
  if (mode === "down") return void request.socket.destroy();
  if (mode === "hanging") return;
  if (mode === "broken") return void response.writeHead(500).end('{"error":"something went wrong"}');
  await sleep(delay);
  collectorApi.emit("request", request, response);
});
let gateAddress = "";

let collector: Collector;
let api: ReturnType<typeof createApi>;
let address = "";
/** Starts the app's API with nothing kept from earlier. */
async function start(options: Parameters<typeof createCollector>[1] = {}) {
  collector = createCollector(gateAddress, { timeout: 150, ...options });
  api = createApi(collector);
  address = await listen(api);
}

before(async () => {
  assert.equal((await sql`select current_database() as name`)[0].name, "stackpager_test");
  gateAddress = await listen(gate);
});
beforeEach(async () => {
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
  [mode, delay, asked, busiest] = ["up", 0, [], 0];
  await sql.unsafe("drop schema public cascade; create schema public");
  await migrate(sql);
  await seed(sql);
});
afterEach(() => {
  collector.close();
  api.close();
  gate.closeAllConnections();
  mock.restoreAll();
});
after(async () => {
  gate.close();
  await sql.end();
});

async function ask(path: string, body?: unknown) {
  const response = await fetch(address + path, body ? { method: "POST", body: JSON.stringify(body) } : {});
  return { status: response.status, body: (await response.json()) as any };
}
const stack = (version: string, tool = "postgresql") => ({
  id: "shop",
  tools: [{ id: tool, version }],
  minSeverity: "low",
  news: [],
});
const alerts = (...stacks: object[]) => ask("/match/alerts", { stacks });
const ids = ({ body }: Awaited<ReturnType<typeof alerts>>) =>
  body.alerts.map(({ id }: any) => id.replace("cve-2026-", ""));
const timesAsked = (part: string) => asked.filter((path) => path.includes(part)).length;
const collectorIn = ({ body }: Awaited<ReturnType<typeof ask>>) =>
  (body.status ?? body).sources.find(({ name }: any) => name === "collector");

test("asks once, and only again when there's new data", async () => {
  await start();
  await collector.check();
  assert.deepEqual(ids(await alerts(stack("18.4"))), ["4", "5"]);
  assert.equal(asked.length, 4, "status, tools, alerts and summaries");
  await alerts(stack("18.4"));
  await collector.check();
  assert.deepEqual(ids(await alerts(stack("18.4"))), ["4", "5"]);
  assert.equal(asked.length, 5, "only the check");

  await save(sql, vulnerability(8, daysAgo(0), 9.9, before184), vulnerability(4, daysAgo(5), 9, before184));
  await alerts(stack("18.4"));
  assert.equal(asked.length, 5, "nobody waits to find out");
  await collector.check();
  assert.deepEqual(ids(await alerts(stack("18.4"))), ["5"]);
  assert.deepEqual(ids(await alerts(stack("18.3"))).slice(0, 2), ["8", "1"]);
});

test("checks for new data by itself", async () => {
  await start({ every: 20 });
  await collector.check();
  await alerts(stack("18.3"));
  await save(sql, vulnerability(8, daysAgo(0), 9.9, before184));
  while (!ids(await alerts(stack("18.3"))).includes("8")) await sleep(10);
});

test("people with the same question at once share one request", async () => {
  await start();
  await collector.check();
  delay = 50;
  const answers = await Promise.all(Array.from({ length: 10 }, () => alerts(stack("18.3"))));
  for (const answer of answers) assert.deepEqual(answer.body, answers[0].body);
  assert.equal(timesAsked("/v1/tools/postgresql/alerts"), 1);
});

test("doesn't send too much at once, so the last ones don't time out", async () => {
  await start();
  await collector.check();
  delay = 40;
  const versions = Array.from({ length: 24 }, (_, i) => stack(`18.${i}`));
  const answers = await Promise.all(versions.map((one) => alerts(one)));
  assert.deepEqual(new Set(answers.map(({ status }) => status)), new Set([200]));
  assert.ok(busiest <= 4, `${busiest} at once`);
});

for (const failure of ["down", "hanging", "broken"] as const) {
  test(`keeps answering when the collector's API is ${failure}, and recovers`, async () => {
    await start();
    await collector.check();
    const everything = async () => ({
      list: (await alerts(stack("18.3"))).body,
      alert: (await ask("/alerts/cve-2026-1")).body,
      related: (await ask("/alerts?tools=postgresql&limit=6")).body,
      explained: (await ask("/match/alert", { stacks: [stack("18.3")], alert: "cve-2026-1" })).body,
      tools: (await ask("/tools")).body,
    });
    const before = await everything();
    assert.equal(before.list.alerts[0].summary, "A flaw. More text.");

    // It knows that there's new data, but can't get it.
    await save(sql, vulnerability(8, daysAgo(0), 9.9, before184));
    await collector.check();
    mode = failure;
    assert.deepEqual(await everything(), before);
    await collector.check();
    asked = [];
    assert.deepEqual(await everything(), before);
    assert.equal(asked.length, 0, "it's known to be gone, so nobody waits for it");

    // Something new can't be answered, which mustn't look like there's nothing.
    const missing = await alerts(stack("17.2"));
    assert.equal(missing.status, 503);
    assert.match(missing.body.error, /^alerts for postgresql 17\.2 aren't available: the collector can't/);
    assert.equal((await ask("/alerts/cve-2026-2")).status, 503, "not a 404, because it may well exist");

    mode = "up";
    await collector.check();
    assert.deepEqual(ids(await alerts(stack("18.3")))[0], "8");
    assert.equal((await alerts(stack("17.2"))).status, 200);
  });
}

test("an alert that shows up without its description is better than none", async () => {
  await start();
  await collector.check();
  await alerts(stack("18.4"));
  await ask("/match/alerts", { stacks: [stack("18.3")], limit: 1 });
  mode = "down";
  await collector.check();
  const { body } = await alerts(stack("18.3"));
  const summaries = Object.fromEntries(body.alerts.map(({ id, summary }: any) => [id, summary]));
  assert.equal(summaries["cve-2026-1"], "A flaw. More text.");
  assert.equal(summaries["cve-2026-2"], "");
});

test("the status says so once the collector's API has been away for a while", async () => {
  await start({ every: 60, retry: 10 });
  await collector.check();
  assert.equal(collectorIn(await ask("/status")), undefined);
  assert.equal(collectorIn(await ask("/match/summary", { stacks: [stack("18.3")] })), undefined);

  mode = "down";
  await collector.check();
  const restarting = await ask("/status");
  assert.equal(restarting.status, 200);
  assert.equal(collectorIn(restarting), undefined, "it could just be restarting");
  await sleep(200);
  for (const answer of [await ask("/status"), await ask("/match/summary", { stacks: [stack("18.3")] })]) {
    const { checked, succeeded, ...rest } = collectorIn(answer);
    assert.deepEqual(rest, {
      name: "collector",
      label: "the collector",
      late: true,
      error: "can't be reached, so alerts may be out of date",
    });
    assert.ok(Date.parse(checked) > Date.parse(succeeded));
    assert.equal((answer.body.status ?? answer.body).ok, false);
  }

  // It tries again by itself.
  mode = "up";
  while (collectorIn(await ask("/status"))) await sleep(10);
});

test("starts without the collector's API, and works as soon as it's there", async () => {
  mode = "down";
  await start({ retry: 60_000 });
  await collector.check();
  assert.equal((await ask("/health")).status, 200);
  for (const answer of [
    await ask("/status"),
    await alerts(stack("18.3")),
    await ask("/match/summary", { stacks: [] }),
    await ask("/alerts"),
  ])
    assert.equal(answer.status, 503);
  mode = "up";
  assert.equal((await alerts(stack("18.3"))).status, 200, "without waiting for the next check");
  assert.equal((await ask("/status")).status, 200);
});

test("forgets what was used longest ago when there's too much", async () => {
  // Enough for about three of these answers.
  const size = (await (await fetch(`${gateAddress}/v1/tools/postgresql/alerts?version=18.3`)).text()).length;
  await start({ maxSize: size * 3 + 5_000 });
  await collector.check();
  const versions = ["18.0", "18.1", "18.2"];
  for (const version of versions) await alerts(stack(version));
  await alerts(stack("18.0"));
  await alerts(stack("18.3"));
  asked = [];
  await alerts(stack("18.0"));
  assert.equal(timesAsked("/alerts?version="), 0);
  await alerts(stack("18.1"));
  assert.equal(timesAsked("/alerts?version=18.1"), 1);
});

test("passes on what the collector's API answers itself", async () => {
  await start();
  await collector.check();
  for (const path of [
    "/status",
    "/tools",
    "/alerts",
    "/alerts?tools=redis,postgresql&kind=vulnerability&severity=high&limit=2&offset=1",
    `/alerts?since=${daysAgo(5)}`,
    "/alerts?tools=nope",
    "/alerts?severity=huge",
    "/alerts/cve-2026-1",
    "/alerts/postgresql-19-release",
    "/alerts/nope",
  ]) {
    const response = await fetch(`${gateAddress}/v1${path}`);
    assert.deepEqual(await ask(path), { status: response.status, body: await response.json() }, path);
  }
  assert.equal((await ask("/alerts/CVE-2026-1")).body.id, "cve-2026-1");
  for (const path of ["/alerts/..%2Fversion", "/alerts/'%20or%201=1", "/v1/version", "/"])
    assert.equal((await ask(path)).status, 404, path);
});

test("explains an alert for many stacks at once, whatever people type as a version", async () => {
  await start();
  const odd = ["18.3, on Debian", "50% of 18.3", "18.3@home", "18.3 & 17,redis@8", "é".repeat(60), "🐘".repeat(30)];
  const stacks = [...odd, ...Array.from({ length: 90 }, (_, i) => `18.${i}`)].map((version, i) => ({
    ...stack(version),
    id: String(i),
  }));
  const { status, body } = await ask("/match/alert", { stacks, alert: "cve-2026-1" });
  assert.equal(status, 200);
  assert.deepEqual(
    body.stacks.map(({ id }: any) => id),
    stacks.map(({ id }) => id),
  );
  assert.deepEqual(
    body.stacks.slice(0, 11).map(({ tools: [{ answer }] }: any) => answer),
    // The first number counts, so the second one is read as version 50.
    ["yes", "no", "yes", "yes", "unknown", "unknown", "yes", "yes", "yes", "yes", "no"],
  );
});
