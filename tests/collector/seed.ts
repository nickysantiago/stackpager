import assert from "node:assert/strict";
import type { Advisory } from "../../collector/src/advisory.ts";
import { rebuildReleaseNews, rebuildVulnerabilities } from "../../collector/src/alerts.ts";
import { parseCveRecord } from "../../collector/src/sources/cve-record.ts";
import { saveAdvisories } from "../../collector/src/store.ts";
import { daysAgo } from "../../collector/src/dates.ts";
import type { Sql } from "../../collector/src/db.ts";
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

/** Removes every table, but only from the database that's meant for it. */
export async function emptyDatabase(sql: Sql) {
  assert.equal((await sql`select current_database() as name`)[0].name, "stackpager_test");
  const tables = await sql`select tablename from pg_tables where schemaname = 'collector'`;
  if (tables.length) await sql.unsafe(`drop table ${tables.map((row) => row.tablename).join(", ")} cascade`);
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
