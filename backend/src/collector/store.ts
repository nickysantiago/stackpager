import type { Advisory } from "../shared/advisory.ts";
import type { Queryable, Sql } from "../shared/db.ts";

/** How far back the first load goes. Anything collected after that is kept. */
export const HISTORY_DAYS = 365;

/**
 * Rows as one JSON text, for jsonb_populate_recordset. PostgreSQL can't store
 * the NUL character, which does turn up in descriptions.
 */
export function toJson(rows: object[]) {
  return JSON.stringify(rows, (_, value) => (typeof value === "string" ? value.replaceAll("\0", "") : value));
}

/**
 * Call this in the same transaction as any change to what an alert shows. Then
 * nobody can see the new number with the old alerts, and a run that stops
 * halfway still counts for what it did change.
 */
export async function raiseDataVersion(tx: Queryable) {
  await tx`update data_version set version = version + 1`;
}

/** What an advisory is about: its CVE, or its own id if it has none. */
const keyOf = (sql: Sql) => sql`coalesce(cve, id)`;

/** Saves advisories and returns the keys of the alerts they belong to. */
export async function saveAdvisories(sql: Sql, advisories: Advisory[]): Promise<string[]> {
  // One statement can't touch a row twice, so the last version of each wins.
  const rows = [...new Map(advisories.map((advisory) => [advisory.id, advisory])).values()].map(
    ({ cvssScore, cvssVector, ...rest }) => ({
      ...rest,
      cvss_score: cvssScore,
      cvss_vector: cvssVector,
    }),
  );
  if (rows.length === 0) return [];
  const saved = await sql`
    insert into advisories
    select * from jsonb_populate_recordset(null::advisories, ${toJson(rows)}::text::jsonb)
    on conflict (source, id) do update set
      cve = excluded.cve, title = excluded.title, description = excluded.description,
      severity = excluded.severity, cvss_score = excluded.cvss_score, cvss_vector = excluded.cvss_vector,
      weakness = excluded.weakness, publisher = excluded.publisher, published = excluded.published,
      updated = excluded.updated, links = excluded.links, affected = excluded.affected
    returning ${keyOf(sql)} as key`;
  return saved.map((row) => row.key);
}

/** Removes advisories that were withdrawn, rejected or no longer concern any tool. */
export async function removeAdvisories(sql: Sql, source: Advisory["source"], ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const removed =
    await sql`delete from advisories where source = ${source} and id in ${sql(ids)} returning ${keyOf(sql)} as key`;
  return removed.map((row) => row.key);
}

/** After a full load, drops whatever from that period the source no longer has. */
export async function removeUnseen(
  sql: Sql,
  source: Advisory["source"],
  since: string,
  seen: Set<string>,
): Promise<string[]> {
  const rows = await sql`select id from advisories where source = ${source} and published >= ${since}`;
  return removeAdvisories(
    sql,
    source,
    rows.map((row) => row.id).filter((id) => !seen.has(id)),
  );
}
