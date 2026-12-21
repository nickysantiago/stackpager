// Fills the database of the browser tests with the alerts in data.ts.
import { rebuildReleaseNews, rebuildVulnerabilities } from "../../backend/src/collector/alerts.ts";
import { sources } from "../../backend/src/collector/collect.ts";
import { connect, migrate } from "../../backend/src/collector/db.ts";
import { parseCveRecord } from "../../backend/src/collector/sources/cve-record.ts";
import { parseGithubAdvisory } from "../../backend/src/collector/sources/github.ts";
import { saveAdvisories } from "../../backend/src/collector/store.ts";
import { cveRecords, daysAgo, epss, exploited, githubAdvisories, releaseLines } from "./data.ts";

const sql = connect();
// It may still be running from the last time, so start over. Make sure it's the one meant for tests.
const [{ name }] = await sql`select current_database() as name`;
if (name !== "stackpager_test") throw new Error(`Refusing to empty the database ${name}`);
await sql.unsafe("drop schema public cascade; create schema public");
await migrate(sql);

const advisories = [...cveRecords.map(parseCveRecord), ...githubAdvisories.map(parseGithubAdvisory)];
// The parsers skip what concerns no tool, which here can only be a mistake in data.ts.
const skipped = advisories.indexOf(null);
if (skipped >= 0) throw new Error(`Advisory ${skipped} in data.ts matches no tool`);

await sql`insert into release_lines ${sql(releaseLines)}`;
await sql`insert into epss ${sql(epss)}`;
await sql`insert into exploited ${sql(exploited)}`;
await rebuildVulnerabilities(
  sql,
  await saveAdvisories(
    sql,
    advisories.filter((advisory) => advisory !== null),
  ),
);
await rebuildReleaseNews(sql);
// Without these, the app would say that it's still collecting.
for (const { name } of sources) {
  await sql`insert into sources (name, checked_at, succeeded_at, cursor)
    values (${name}, now(), now(), jsonb_build_object('date', ${daysAgo(0)}::text))`;
}
const [{ count }] = await sql`select count(*)::int as count from alerts`;
console.log(`seed: ${count} alerts`);
await sql.end();
