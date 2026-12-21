import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, mock, test } from "node:test";
import { createApi } from "../../backend/src/api.ts";
import { createCollector, type Collector } from "../../backend/src/collector.ts";
import { daysAgo } from "../../backend/src/dates.ts";
import { before184, listen, startFakeCollector, vulnerability, type FakeCollector } from "./fake-collector.ts";

// How the app's API gets by when the collector's API is slow, goes down or comes
// back, and how it keeps from asking the same thing twice.

let fake: FakeCollector;
let collector: Collector;
let api: ReturnType<typeof createApi>;
let address = "";
/** Starts the app's API with nothing kept from earlier. */
async function start(options: Parameters<typeof createCollector>[1] = {}) {
  collector = createCollector(fake.address, { timeout: 150, ...options });
  api = createApi(collector);
  address = await listen(api);
}

beforeEach(async () => {
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
  fake = await startFakeCollector();
});
afterEach(() => {
  collector.close();
  api.close();
  fake.close();
  mock.restoreAll();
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
const timesAsked = (part: string) => fake.asked.filter((path) => path.includes(part)).length;
const collectorIn = ({ body }: Awaited<ReturnType<typeof ask>>) =>
  (body.status ?? body).sources.find(({ name }: any) => name === "collector");

test("asks once, and only again when there's new data", async () => {
  await start();
  await collector.check();
  assert.deepEqual(ids(await alerts(stack("18.4"))), ["4", "5"]);
  assert.equal(fake.asked.length, 4, "status, tools, alerts and summaries");
  await alerts(stack("18.4"));
  await collector.check();
  assert.deepEqual(ids(await alerts(stack("18.4"))), ["4", "5"]);
  assert.equal(fake.asked.length, 5, "only the check");

  fake.save(
    vulnerability(8, daysAgo(0), 9.9, "critical", before184),
    vulnerability(4, daysAgo(5), 9, "critical", before184),
  );
  await alerts(stack("18.4"));
  assert.equal(fake.asked.length, 5, "nobody waits to find out");
  await collector.check();
  assert.deepEqual(ids(await alerts(stack("18.4"))), ["5"]);
  assert.deepEqual(ids(await alerts(stack("18.3"))).slice(0, 2), ["8", "1"]);
});

test("checks for new data by itself", async () => {
  await start({ every: 20 });
  await collector.check();
  await alerts(stack("18.3"));
  fake.save(vulnerability(8, daysAgo(0), 9.9, "critical", before184));
  while (!ids(await alerts(stack("18.3"))).includes("8")) await sleep(10);
});

test("people with the same question at once share one request", async () => {
  await start();
  await collector.check();
  fake.delay = 50;
  const answers = await Promise.all(Array.from({ length: 10 }, () => alerts(stack("18.3"))));
  for (const answer of answers) assert.deepEqual(answer.body, answers[0].body);
  assert.equal(timesAsked("/v1/tools/postgresql/alerts"), 1);
});

test("doesn't send too much at once, so the last ones don't time out", async () => {
  await start();
  await collector.check();
  fake.delay = 40;
  const versions = Array.from({ length: 24 }, (_, i) => stack(`18.${i}`));
  const answers = await Promise.all(versions.map((one) => alerts(one)));
  assert.deepEqual(new Set(answers.map(({ status }) => status)), new Set([200]));
  assert.ok(fake.busiest <= 4, `${fake.busiest} at once`);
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
    fake.save(vulnerability(8, daysAgo(0), 9.9, "critical", before184));
    await collector.check();
    fake.mode = failure;
    assert.deepEqual(await everything(), before);
    await collector.check();
    fake.asked = [];
    assert.deepEqual(await everything(), before);
    assert.equal(fake.asked.length, 0, "it's known to be gone, so nobody waits for it");

    // Something new can't be answered, which mustn't look like there's nothing.
    const missing = await alerts(stack("17.2"));
    assert.equal(missing.status, 503);
    assert.match(missing.body.error, /^alerts for postgresql 17\.2 aren't available: the collector can't/);
    assert.equal((await ask("/alerts/cve-2026-2")).status, 503, "not a 404, because it may well exist");

    fake.mode = "up";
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
  fake.mode = "down";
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

  fake.mode = "down";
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
  fake.mode = "up";
  while (collectorIn(await ask("/status"))) await sleep(10);
});

test("starts without the collector's API, and works as soon as it's there", async () => {
  fake.mode = "down";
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
  fake.mode = "up";
  assert.equal((await alerts(stack("18.3"))).status, 200, "without waiting for the next check");
  assert.equal((await ask("/status")).status, 200);
});

test("forgets what was used longest ago when there's too much", async () => {
  // Enough for three of these answers, but not for four.
  const size = (await (await fetch(`${fake.address}/v1/tools/postgresql/alerts?version=18.0`)).text()).length;
  await start({ maxSize: size * 3.5 });
  await collector.check();
  const versions = ["18.0", "18.1", "18.2"];
  for (const version of versions) await alerts(stack(version));
  await alerts(stack("18.0"));
  await alerts(stack("18.3"));
  fake.asked = [];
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
    "/alerts?tools=redis,linux",
    "/alerts?tools=postgresql&limit=2",
    "/alerts?tools=nope",
    "/alerts/cve-2026-1",
    "/alerts/postgresql-19-release",
    "/alerts/nope",
  ]) {
    const response = await fetch(`${fake.address}/v1${path}`);
    assert.deepEqual(await ask(path), { status: response.status, body: await response.json() }, path);
  }
  assert.equal((await ask("/alerts/CVE-2026-1")).body.id, "cve-2026-1");
  for (const path of ["/alerts/..%2Fversion", "/alerts/'%20or%201=1", "/v1/version", "/"])
    assert.equal((await ask(path)).status, 404, path);
});

test("explains an alert for many stacks at once, whatever people type as a version", async () => {
  await start();
  const odd = ["18.3, on Debian", "50% of 18.3", "18.3@home", "18.3 & 17,redis@8", "é".repeat(60), "🐘".repeat(30)];
  const versions = ["18.3", "18.4", ...odd, ...Array.from({ length: 90 }, (_, i) => `18.${i + 10}`)];
  const stacks = versions.map((version, i) => ({ ...stack(version), id: String(i) }));
  const { status, body } = await ask("/match/alert", { stacks, alert: "cve-2026-1" });
  assert.equal(status, 200);
  assert.deepEqual(
    body.stacks.map(({ tools: [{ version, answer }] }: any) => [version, answer]),
    versions.map((version) => [version, version === "18.3" ? "yes" : version === "18.4" ? "no" : "unknown"]),
  );
  assert.ok(Math.max(...fake.asked.map(({ length }) => length)) < 14_000, "Node turns away addresses over 16 KB");
});
