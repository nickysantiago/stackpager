import assert from "node:assert/strict";
import { once } from "node:events";
import { readdir } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { after, before, beforeEach, mock, test } from "node:test";
import { gzipSync } from "node:zlib";
import { createApi } from "../../backend/src/api/api.ts";
import { isDue, runSource, sources } from "../../backend/src/collector/collect.ts";
import { connect, migrate } from "../../backend/src/shared/db.ts";
import { changeFiles, type Release } from "../../backend/src/collector/sources/cve-list.ts";
import { daysAgo } from "../../backend/src/shared/dates.ts";
import { tools } from "../../backend/src/shared/tools.ts";
import { type Answer, cveRecord, fakeInternet, githubAdvisory, postgres, zip } from "./helpers.ts";

// Runs the collectors and the API together on a real database, with fake sources.

const sql = connect();
const api = createApi(sql);
const realFetch = globalThis.fetch;
let address = "";

before(async () => {
  // These tests empty the database, so make sure it's the one meant for them.
  assert.equal((await sql`select current_database() as name`)[0].name, "stackpager_test");
  api.listen(0);
  await once(api, "listening");
  address = `http://localhost:${(api.address() as AddressInfo).port}`;
});
after(async () => {
  api.close();
  await sql.end();
});
beforeEach(async () => {
  mock.restoreAll();
  mock.method(console, "log", () => {});
  mock.method(console, "warn", () => {});
  mock.method(console, "error", () => {});
  await sql.unsafe("drop schema public cascade; create schema public");
  await migrate(sql);
});

const source = (name: string) => sources.find((entry) => entry.name === name)!;
const run = (name: string) => runSource(sql, source(name));
async function get(path: string) {
  const response = await realFetch(address + path);
  return { status: response.status, body: (await response.json()) as any };
}

const release = (tag: string, publishedAt: string, ...files: string[]): Release => ({
  tag_name: tag,
  published_at: publishedAt,
  assets: files.map((name) => ({ name, browser_download_url: `https://files.test/${name}` })),
});
const today = daysAgo(0);
const archiveName = `${today}_all_CVEs_at_midnight.zip.zip`;
const changesName = `${today}_delta_CVEs_at_0100Z.zip`;

/** The CVE list, with an archive made at midnight and one hourly change file. */
function cveList(archive: object[], changes: object[], publishedAt = `${today}T01:30:00Z`) {
  const pack = (folder: string, records: any[]) =>
    zip(
      Object.fromEntries(
        records.map((record) => [`${folder}/${record.cveMetadata.cveId}.json`, JSON.stringify(record)]),
      ),
    );
  return (url: URL): Answer => {
    if (url.pathname.endsWith("/releases"))
      return url.searchParams.get("page") === "1"
        ? [release(`cve_${today}_0100Z`, publishedAt, archiveName, changesName)]
        : [];
    if (url.pathname === `/${archiveName}`) return zip({ "cves.zip": pack("cves/2026/0xxx", archive) });
    if (url.pathname === `/${changesName}`) return pack("deltaCves", changes);
  };
}

test("loads the CVE archive, then only changes", async () => {
  const old = cveRecord(
    "CVE-2020-1",
    { title: "Old", affected: [postgres()] },
    { datePublished: "2020-01-01T00:00:00Z" },
  );
  const first = cveRecord("CVE-2026-1", { title: "First", affected: [postgres()] });
  const second = cveRecord("CVE-2026-2", { title: "Second", affected: [postgres()] });
  let requests = fakeInternet(cveList([old, first, second], []));
  assert.equal(await run("cve"), true);
  assert.deepEqual((await get("/alerts")).body.alerts.map((alert: any) => alert.title).sort(), ["First", "Second"]);
  assert.deepEqual(
    (await readdir(tmpdir())).filter((name) => name.startsWith("cve-list-")),
    [],
    "the download is cleaned up",
  );

  // Next hour: one edited, one rejected, one new.
  const changed = [
    cveRecord("CVE-2026-1", { title: "First, edited", affected: [postgres()] }),
    cveRecord("CVE-2026-2", {}, { state: "REJECTED" }),
    cveRecord("CVE-2026-3", { title: "Third\0", affected: [postgres()] }),
  ];
  requests = fakeInternet(cveList([], changed, `${today}T02:30:00Z`));
  assert.equal(await run("cve"), true);
  assert.ok(!requests.some((url) => url.pathname.includes("all_CVEs")), "doesn't download the archive again");
  assert.deepEqual((await get("/alerts")).body.alerts.map((alert: any) => alert.title).sort(), [
    "First, edited",
    "Third",
  ]);
});

test("a full reload drops what the source no longer lists, but keeps older history", async () => {
  fakeInternet((url) =>
    url.host === "api.github.com" && url.pathname === "/advisories"
      ? url.searchParams.get("ecosystem") === "npm"
        ? [githubAdvisory()]
        : []
      : cveList(
          [cveRecord("CVE-2026-1", { affected: [postgres()] }), cveRecord("CVE-2026-2", { affected: [postgres()] })],
          [],
        )(url),
  );
  await run("cve");
  await run("github");
  // CVE-2026-2 was collected long ago. The cursors are from an older tool list.
  await sql`update advisories set published = ${daysAgo(500)} where id = 'CVE-2026-2'`;
  assert.equal(await isDue(sql, source("cve")), false);
  await sql`update sources set cursor = jsonb_set(cursor, '{tools}', '"older"')`;
  assert.equal(await isDue(sql, source("cve")), true, "a new tool list can't wait");
  await sql`update sources set error = 'down' where name = 'github'`;
  assert.equal(await isDue(sql, source("github")), false, "but a failing source isn't asked non-stop");
  fakeInternet((url) =>
    url.pathname === "/advisories" ? [] : cveList([cveRecord("CVE-2026-3", { affected: [postgres()] })], [])(url),
  );
  await run("cve");
  await run("github");
  assert.deepEqual((await get("/alerts")).body.alerts.map((alert: any) => alert.id).sort(), [
    "cve-2026-2",
    "cve-2026-3",
  ]);
});

test("picks one change file for each day", () => {
  const files = changeFiles([
    release("cve_2026-12-19_0200Z", "2026-12-19T02:30:00Z", "2026-12-19_delta_CVEs_at_0200Z.zip"),
    release("cve_2026-12-19_0100Z", "2026-12-19T01:30:00Z", "2026-12-19_delta_CVEs_at_0100Z.zip"),
    release("cve_2026-12-18_at_end_of_day", "2026-12-19T00:32:00Z", "2026-12-18_delta_CVEs_at_end_of_day.zip"),
    release("cve_2026-12-18_2300Z", "2026-12-18T23:30:00Z", "2026-12-18_delta_CVEs_at_2300Z.zip"),
  ]);
  assert.deepEqual(files, [
    "https://files.test/2026-12-18_delta_CVEs_at_end_of_day.zip",
    "https://files.test/2026-12-19_delta_CVEs_at_0200Z.zip",
  ]);
});

test("follows GitHub advisories through later pages, changes and withdrawal", async () => {
  const page2 = "https://api.github.com/advisories?page=2";
  let requests = fakeInternet((url) => {
    if (url.searchParams.get("page") === "2")
      return [githubAdvisory({ ghsa_id: "GHSA-2", cve_id: null, summary: "From page two" })];
    if (url.searchParams.get("ecosystem") !== "npm") return [];
    return Response.json([githubAdvisory()], { headers: { link: `<${page2}>; rel="next"` } });
  });
  assert.equal(await run("github"), true);
  assert.equal((await get("/alerts?tools=nextjs")).body.total, 2);
  assert.match(requests[0].searchParams.get("published")!, /^>=\d{4}-\d\d-\d\d$/);

  requests = fakeInternet((url) =>
    url.searchParams.get("ecosystem") === "npm" ? [githubAdvisory({ withdrawn_at: today })] : [],
  );
  assert.equal(await run("github"), true);
  // GitHub answers 422 to a time with milliseconds.
  assert.match(requests[0].searchParams.get("modified")!, /^>=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.deepEqual(
    (await get("/alerts")).body.alerts.map((alert: any) => alert.title),
    ["From page two"],
  );
});

test("adds exploit data to alerts, and lists release news", async () => {
  fakeInternet((url) => {
    if (url.host === "www.cisa.gov")
      return { vulnerabilities: [{ cveID: "CVE-2026-1", dateAdded: today, knownRansomwareCampaignUse: "Known" }] };
    if (url.host === "epss.empiricalsecurity.com")
      return gzipSync(`#model_version:v1,score_date:${today}T00:00:00Z\ncve,epss,percentile\nCVE-2026-1,0.5,0.99\n`);
    if (url.host === "endoflife.date") {
      const names = Object.values(tools).flatMap(({ endoflife }) => endoflife ?? []);
      const releases = [
        { name: "1", label: "1", releaseDate: daysAgo(10), eolFrom: daysAgo(1), latest: { name: "1.2", link: null } },
      ];
      return {
        result: names.map((name) => ({
          name,
          label: name,
          links: { html: `https://endoflife.date/${name}` },
          releases: name === "postgresql" ? releases : [],
        })),
      };
    }
    return cveList(
      [cveRecord("CVE-2026-1", { affected: [postgres()] }), cveRecord("CVE-2026-2", { affected: [postgres()] })],
      [],
    )(url);
  });
  for (const name of ["cve", "exploited", "epss", "releases"]) assert.equal(await run(name), true, name);

  const { body } = await get("/alerts/CVE-2026-1");
  assert.deepEqual(body.exploited, { since: today, ransomware: true });
  assert.deepEqual(body.epss, { probability: 0.5, percentile: 0.99, date: today });
  assert.deepEqual(body.tools[0].affected[0].fixed, ["18.4"]);
  assert.deepEqual(
    (await get("/alerts?exploited")).body.alerts.map((alert: any) => alert.id),
    ["cve-2026-1"],
  );
  assert.equal((await get("/alerts?kind=release")).body.total, 1);
  assert.equal((await get("/alerts?kind=end-of-life")).body.alerts[0].title, "postgresql 1 is no longer supported");
});

test("a failing source is recorded, retried sooner, and keeps its data", async () => {
  fakeInternet(cveList([cveRecord("CVE-2026-1", { affected: [postgres()] })], []));
  await run("cve");
  fakeInternet(() => undefined);
  assert.equal(await run("cve"), false);
  assert.equal(await run("releases"), false);

  assert.equal((await get("/alerts")).body.total, 1);
  const { body } = await get("/status");
  const status = (name: string) => body.sources.find((entry: any) => entry.name === name);
  assert.equal(body.ok, false);
  assert.match(status("cve").error, /HTTP 404/);
  assert.equal(status("cve").late, false, "it worked a moment ago");
  assert.equal(status("releases").late, true, "it never worked");

  const in16Minutes = Date.now() + 16 * 60_000;
  assert.equal(await isDue(sql, source("releases")), false);
  assert.equal(await isDue(sql, source("releases"), in16Minutes), true);
});

const dataVersion = async () => (await sql`select version from data_version`)[0].version as number;
/** Runs a source on what it now finds, and returns whether the data version went up. */
async function changes(name: string, answer: (url: URL) => Answer) {
  const before = await dataVersion();
  fakeInternet(answer);
  assert.equal(await run(name), true, name);
  const after = await dataVersion();
  assert.ok(after >= before);
  return after > before;
}

test("the data version goes up when a vulnerability changes, and only then", async () => {
  const first = cveRecord("CVE-2026-1", { title: "First", affected: [postgres()] });
  const unrelated = cveRecord("CVE-2026-2", { affected: [{ vendor: "nobody", product: "nothing" }] });
  // Each round is a newer release, or its changes wouldn't be read.
  let round = 0;
  const next = async (...records: object[]) => {
    const requests: string[] = [];
    const files = cveList([], records, `${today}T02:30:${String(++round).padStart(2, "0")}Z`);
    const changed = await changes("cve", (url) => (requests.push(url.pathname), files(url)));
    assert.ok(requests.includes(`/${changesName}`));
    return changed;
  };
  assert.equal(await changes("cve", cveList([first], [])), true, "new");
  assert.equal(await next(first), false, "the same again");
  assert.equal(await next(unrelated), false, "not about any tool");
  const edited = cveRecord("CVE-2026-1", { title: "First, edited", affected: [postgres()] });
  assert.equal(await next(edited), true, "another title");
  const fixed = [{ version: "18", lessThan: "18.5", status: "affected", versionType: "rpm" }];
  const moved = cveRecord("CVE-2026-1", { title: "First, edited", affected: [postgres(fixed)] });
  assert.equal(await next(moved), true, "only other versions");
  const redis = { vendor: "redis", product: "redis", versions: [] };
  assert.equal(
    await next(cveRecord("CVE-2026-1", { title: "First, edited", affected: [redis] })),
    true,
    "another tool",
  );
  assert.deepEqual(
    (await get("/alerts/cve-2026-1")).body.tools.map(({ id }: any) => id),
    ["redis"],
  );
  assert.equal(await next(cveRecord("CVE-2026-1", {}, { state: "REJECTED" })), true, "gone");
  assert.equal(await next(cveRecord("CVE-2026-1", {}, { state: "REJECTED" })), false, "still gone");
});

test("the data version goes up with exploit data and release news", async () => {
  const catalog =
    (...entries: [cve: string, ransomware: string][]) =>
    () => ({
      vulnerabilities: entries.map(([cveID, knownRansomwareCampaignUse]) => ({
        cveID,
        dateAdded: today,
        knownRansomwareCampaignUse,
      })),
    });
  assert.equal(await changes("exploited", catalog(["CVE-2026-1", "Unknown"], ["CVE-2026-2", "Unknown"])), true);
  assert.equal(await changes("exploited", catalog(["CVE-2026-2", "Unknown"], ["CVE-2026-1", "Unknown"])), false);
  assert.equal(await changes("exploited", catalog(["CVE-2026-1", "Known"], ["CVE-2026-2", "Unknown"])), true);
  assert.equal(await changes("exploited", catalog(["CVE-2026-1", "Known"])), true);
  assert.deepEqual(
    (await sql`select * from exploited`).map((row) => ({ ...row })),
    [{ cve: "CVE-2026-1", added: today, ransomware: true }],
  );

  const scores = (day: string) => () =>
    gzipSync(`#model_version:v1,score_date:${day}T00:00:00Z\ncve,epss,percentile\nCVE-2026-1,0.5,0.99\n`);
  assert.equal(await changes("epss", scores(daysAgo(1))), true);
  assert.equal(await changes("epss", scores(daysAgo(1))), false);
  assert.equal(await changes("epss", scores(today)), true);

  const lines = (supportEnds: string) => () => ({
    result: Object.values(tools)
      .flatMap(({ endoflife }) => endoflife ?? [])
      .map((name) => ({
        name,
        label: name,
        links: { html: `https://endoflife.date/${name}` },
        releases:
          name === "postgresql"
            ? [{ name: "1", label: "1", releaseDate: daysAgo(10), eolFrom: supportEnds, latest: null }]
            : [],
      })),
  });
  assert.equal(await changes("releases", lines(daysAgo(1))), true);
  assert.equal(await changes("releases", lines(daysAgo(1))), false);
  assert.equal(await changes("releases", lines(daysAgo(-9))), true, "support goes on after all");
  assert.equal((await get("/alerts?kind=end-of-life")).body.total, 0);
});

test("a run that fails halfway still counts for what it changed", async () => {
  const before = await dataVersion();
  const files = cveList([cveRecord("CVE-2026-1", { affected: [postgres()] })], []);
  fakeInternet((url) => (url.pathname === `/${changesName}` ? undefined : files(url)));
  assert.equal(await run("cve"), false);
  assert.equal((await get("/alerts")).body.total, 1);
  assert.ok((await dataVersion()) > before);
});

test("an alert is never saved without raising the data version", async () => {
  await sql`alter table data_version add check (version < 2)`;
  fakeInternet(cveList([cveRecord("CVE-2026-1", { affected: [postgres()] })], []));
  assert.equal(await run("cve"), false);
  assert.equal((await get("/alerts")).body.total, 0);
});

test("a run that was interrupted is due again right away", async () => {
  const stuck = { ...source("cve"), run: () => new Promise(() => {}) };
  void runSource(sql, stuck);
  while ((await sql`select 1 from sources where name = 'cve'`).length === 0);
  assert.equal(await isDue(sql, source("cve")), true);
});

test("one unreadable record doesn't stop the rest", async () => {
  const broken = { cveMetadata: { cveId: "CVE-2026-9", state: "PUBLISHED", datePublished: `${today}T00:00:00Z` } };
  fakeInternet(cveList([broken, cveRecord("CVE-2026-1", { affected: [postgres()] })], []));
  assert.equal(await run("cve"), true);
  assert.equal((await get("/alerts")).body.total, 1);
});

test("the API filters, pages and turns away bad input", async () => {
  const scored = (id: string, baseScore: number, published: string) =>
    cveRecord(
      id,
      { affected: [postgres()], metrics: [{ cvssV3_1: { baseScore } }] },
      { datePublished: `${published}T00:00:00Z` },
    );
  fakeInternet(
    cveList(
      [
        scored("CVE-2026-1", 9.8, daysAgo(1)),
        scored("CVE-2026-2", 7.5, daysAgo(2)),
        scored("CVE-2026-3", 5, daysAgo(40)),
      ],
      [],
    ),
  );
  await run("cve");
  const ids = async (query: string) => (await get(`/alerts?${query}`)).body.alerts.map((alert: any) => alert.id);
  assert.deepEqual(await ids("tools=postgresql,redis"), ["cve-2026-1", "cve-2026-2", "cve-2026-3"]);
  assert.deepEqual(await ids("tools=redis"), []);
  assert.deepEqual(await ids("severity=high"), ["cve-2026-1", "cve-2026-2"]);
  assert.deepEqual(await ids(`since=${daysAgo(30)}`), ["cve-2026-1", "cve-2026-2"]);
  assert.deepEqual(await ids("limit=1&offset=1"), ["cve-2026-2"]);

  for (const query of [
    "tools=nope",
    "tools=__proto__",
    "severity=huge",
    "kind=x",
    "since=yesterday",
    "limit=100000",
    "limit=-1",
  ]) {
    assert.equal((await get(`/alerts?${query}`)).status, 400, query);
  }
  for (const path of ["/", "/alerts/nope", "/alerts/'%20or%201=1", "/../etc/passwd"])
    assert.equal((await get(path)).status, 404, path);
  assert.equal((await realFetch(`${address}/alerts`, { method: "POST" })).status, 405);
});

test("says which tools nothing is watched for", async () => {
  const { body } = await get("/tools");
  const unwatched = body.tools
    .filter((tool: any) => !tool.vulnerabilities && !tool.support)
    .map((tool: any) => tool.id);
  assert.deepEqual(unwatched, ["vanilla-web", "circleci", "bitbucket"]);
});
