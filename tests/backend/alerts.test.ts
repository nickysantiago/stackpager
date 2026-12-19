import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeAdvisories, releaseAlerts } from "../../backend/src/collector/alerts.ts";
import { parseCveRecord } from "../../backend/src/collector/sources/cve-record.ts";
import { parseGithubAdvisory } from "../../backend/src/collector/sources/github.ts";
import { cveRecord, githubAdvisory } from "./helpers.ts";

test("the same CVE from two sources becomes one alert", () => {
  const github = parseGithubAdvisory(githubAdvisory())!;
  const cve = parseCveRecord(
    cveRecord(
      "CVE-2026-1000",
      {
        title: "vercel/next.js CVE title",
        descriptions: [{ lang: "en", value: "Plain description." }],
        affected: [{ vendor: "vercel", product: "next.js", versions: [{ version: "< 16.4.5", status: "affected" }] }],
        metrics: [{ cvssV4_0: { baseScore: 9.1, vectorString: "CVSS:4.0/AV:N" } }],
        references: [{ url: "https://nextjs.org/blog/fix" }],
      },
      { datePublished: "2026-01-02T00:00:00Z" },
    ),
  )!;
  const { alert, tools } = mergeAdvisories([cve, github]);
  assert.equal(alert.id, "cve-2026-1000");
  assert.equal(alert.title, "Next.js: cookies can leak", "GitHub's title");
  assert.equal(alert.description, "Plain description.", "the CVE's text");
  assert.equal(alert.severity, "critical", "the publisher's score");
  assert.equal(alert.published, "2026-01-02", "the earlier date");
  assert.equal(alert.links.filter(({ url }) => url === "https://nextjs.org/blog/fix").length, 1);
  assert.equal(tools.length, 1);
  assert.deepEqual(tools[0].affected[0].fixed, ["15.5.29", "16.4.5"], "GitHub's versions");
});

test("an advisory without a CVE keeps its own id", () => {
  const { alert } = mergeAdvisories([parseGithubAdvisory(githubAdvisory({ cve_id: null }))!]);
  assert.equal(alert.id, "ghsa-aaaa-bbbb-cccc");
  assert.equal(alert.cve, null);
});

test("release news covers the past year, and ended support stays relevant", () => {
  const line = (name: string, released: string, supportEnds: string | null) => ({
    tool_id: "postgresql",
    name,
    label: `PostgreSQL ${name}`,
    released,
    support_ends: supportEnds,
    latest: `${name}.1`,
    link: "https://endoflife.date/postgresql",
  });
  const alerts = releaseAlerts(
    [
      line("13", "2020-09-24", "2025-11-13"),
      line("14", "2021-09-30", "2026-11-12"),
      line("19", "2026-11-19", "2031-11-19"),
      line("20", "2027-09-30", null),
    ],
    "2026-12-19",
  );
  assert.deepEqual(
    alerts.map(({ alert }) => [alert.id, alert.title, alert.published]),
    [
      // Someone who still runs 13 has to know, however long ago it ended.
      ["postgresql-13-end-of-life", "PostgreSQL 13 is no longer supported", "2025-11-13"],
      ["postgresql-14-end-of-life", "PostgreSQL 14 is no longer supported", "2026-11-12"],
      ["postgresql-19-release", "PostgreSQL 19 released", "2026-11-19"],
    ],
  );
  assert.equal(
    alerts[1].alert.description,
    "Support ended on November 12, 2026, so new security fixes may not come. The latest release is 14.1.",
  );
});
