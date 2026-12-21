import type { Advisory } from "../../backend/src/collector/advisory.ts";
import { rebuildReleaseNews, rebuildVulnerabilities } from "../../backend/src/collector/alerts.ts";
import { parseCveRecord } from "../../backend/src/collector/sources/cve-record.ts";
import { saveAdvisories } from "../../backend/src/collector/store.ts";
import { daysAgo } from "../../backend/src/shared/dates.ts";
import type { Sql } from "../../backend/src/collector/db.ts";
import { cveRecord, postgres } from "./helpers.ts";

// The alerts that the matching rules and the collector's API are tested with.

export const vulnerability = (id: number, published: string, score: number | null, ...affected: object[]): Advisory =>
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
export const before184 = postgres();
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

export async function save(sql: Sql, ...advisories: Advisory[]) {
  await rebuildVulnerabilities(sql, await saveAdvisories(sql, advisories));
}

/** Adds the alerts to an empty database. */
export async function seed(sql: Sql) {
  await save(
    sql,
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
}
