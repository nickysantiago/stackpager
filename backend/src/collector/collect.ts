import { createHash } from "node:crypto";
import type { Advisory } from "../shared/advisory.ts";
import { daysAgo } from "../shared/dates.ts";
import { connect, migrate, type Sql } from "../shared/db.ts";
import { sourceInfo, type SourceInfo } from "../shared/source-info.ts";
import { packagesByEcosystem, toolsVersion } from "../shared/tools.ts";
import { rebuildReleaseNews, rebuildVulnerabilities } from "./alerts.ts";
import { changeFiles, findArchive, readArchive, readChangeFile, releasesSince } from "./sources/cve-list.ts";
import { parseCveRecord, type CveRecord } from "./sources/cve-record.ts";
import { fetchReleaseLines } from "./sources/endoflife.ts";
import { fetchEpss, fetchExploited } from "./sources/exploitation.ts";
import { fetchGithubAdvisories, parseGithubAdvisory } from "./sources/github.ts";
import { HISTORY_DAYS, raiseDataVersion, removeAdvisories, removeUnseen, saveAdvisories, toJson } from "./store.ts";

const HOUR = 60 * 60_000;
const RETRY = HOUR / 4;

export type Source = SourceInfo & {
  /** Collects what changed since the last run and returns where to continue next time. */
  run(sql: Sql, cursor: unknown): Promise<unknown>;
};

/** Raise this when records are read differently, so that everything is loaded again. */
const PARSER_VERSION = 5;
const toolsHash = createHash("sha256").update(`${PARSER_VERSION} ${toolsVersion}`).digest("hex").slice(0, 16);

/** Saves parsed advisories in batches, and removes those that parse to nothing. */
async function store<Raw>(
  sql: Sql,
  source: Advisory["source"],
  raws: AsyncIterable<Raw>,
  parse: (raw: Raw) => Advisory | null,
  idOf: (raw: Raw) => string,
) {
  const seen = new Set<string>();
  const changed: string[] = [];
  let keep: Advisory[] = [];
  let drop: string[] = [];
  let unreadable = 0;
  const flush = async () => {
    changed.push(...(await saveAdvisories(sql, keep)), ...(await removeAdvisories(sql, source, drop)));
    keep = [];
    drop = [];
  };
  for await (const raw of raws) {
    let advisory: Advisory | null;
    try {
      advisory = parse(raw);
    } catch (error) {
      // One odd record shouldn't stop the rest.
      unreadable++;
      console.warn(`${source}: can't read ${idOf(raw)}:`, error);
      continue;
    }
    if (advisory) {
      seen.add(advisory.id);
      keep.push(advisory);
    } else {
      drop.push(idOf(raw));
    }
    if (keep.length >= 500 || drop.length >= 5_000) await flush();
  }
  await flush();
  if (unreadable > 0) console.warn(`${source}: skipped ${unreadable} unreadable records`);
  return { seen, changed };
}

type GithubCursor = { tools: string; checked: string };

const github: Source = {
  ...sourceInfo.github,
  async run(sql, saved) {
    const cursor = saved as GithubCursor | null;
    const started = new Date();
    const full = cursor?.tools !== toolsHash;
    const published = daysAgo(HISTORY_DAYS);
    // An hour of overlap, in case an advisory shows up late.
    const since = full ? { published } : { changed: new Date(Date.parse(cursor.checked) - HOUR) };
    async function* all() {
      for (const [ecosystem, packages] of packagesByEcosystem())
        yield* fetchGithubAdvisories(ecosystem, packages, since);
    }
    const { seen, changed } = await store(sql, "github", all(), parseGithubAdvisory, (raw) => raw.ghsa_id);
    if (full) changed.push(...(await removeUnseen(sql, "github", published, seen)));
    await rebuildVulnerabilities(sql, changed);
    console.log(`github: ${seen.size} advisories ${full ? "loaded" : "changed"}`);
    return { tools: toolsHash, checked: started.toISOString() } satisfies GithubCursor;
  },
};

type CveCursor = { tools: string; release: string };

const cve: Source = {
  ...sourceInfo.cve,
  async run(sql, saved) {
    const cursor = saved as CveCursor | null;
    const published = daysAgo(HISTORY_DAYS);
    const idOf = (raw: CveRecord) => raw.cveMetadata.cveId;
    // Old records get edited too. They only matter if we already have them.
    const parse = (raw: CveRecord) => ((raw.cveMetadata.datePublished ?? "") >= published ? parseCveRecord(raw) : null);

    let releases = cursor?.tools === toolsHash ? await releasesSince(cursor.release) : null;
    if (!releases) {
      const latest = await releasesSince(new Date(Date.now() - 36 * HOUR).toISOString());
      const archive = findArchive(latest ?? []);
      if (!archive) throw new Error("the CVE list has no archive in its recent releases");
      console.log(`cve: loading the archive of ${archive.day}, which takes a few minutes`);
      const { seen, changed } = await store(sql, "cve", readArchive(archive.url, published), parse, idOf);
      changed.push(...(await removeUnseen(sql, "cve", published, seen)));
      await rebuildVulnerabilities(sql, changed);
      console.log(`cve: ${seen.size} records loaded`);
      releases = latest!.filter((release) => release.published_at > `${archive.day}T00:00:00Z`);
    }

    async function* changes() {
      for (const url of changeFiles(releases!)) yield* readChangeFile(url);
    }
    const { seen, changed } = await store(sql, "cve", changes(), parse, idOf);
    await rebuildVulnerabilities(sql, changed);
    console.log(`cve: ${seen.size} records changed`);
    const newest = releases
      .map((release) => release.published_at)
      .sort()
      .at(-1);
    return { tools: toolsHash, release: newest ?? cursor!.release } satisfies CveCursor;
  },
};

const exploited: Source = {
  ...sourceInfo.exploited,
  async run(sql) {
    const entries = await fetchExploited();
    if (entries.length === 0) throw new Error("CISA's catalog came back empty");
    await sql.begin(async (tx) => {
      const catalog = toJson(entries);
      const removed = await tx`
        delete from exploited where cve not in
          (select cve from jsonb_populate_recordset(null::exploited, ${catalog}::text::jsonb))`;
      const saved = await tx`
        insert into exploited select * from jsonb_populate_recordset(null::exploited, ${catalog}::text::jsonb)
        on conflict (cve) do update set added = excluded.added, ransomware = excluded.ransomware
        where (exploited.added, exploited.ransomware) is distinct from (excluded.added, excluded.ransomware)`;
      if (removed.count + saved.count > 0) await raiseDataVersion(tx);
    });
    console.log(`exploited: ${entries.length} CVEs`);
    return null;
  },
};

const epss: Source = {
  ...sourceInfo.epss,
  async run(sql, saved) {
    const cursor = saved as { date: string } | null;
    const { date, scores } = await fetchEpss();
    if (date === cursor?.date) return cursor;
    if (scores.length === 0) throw new Error("the EPSS file has no scores");
    await sql.begin(async (tx) => {
      await tx`delete from epss`;
      for (let start = 0; start < scores.length; start += 50_000) {
        await tx`insert into epss select * from jsonb_populate_recordset(null::epss, ${toJson(scores.slice(start, start + 50_000))}::text::jsonb)`;
      }
      // Alerts show this date next to the score, so the two change together.
      await tx`update sources set cursor = ${JSON.stringify({ date })}::text::jsonb where name = ${sourceInfo.epss.name}`;
      await raiseDataVersion(tx);
    });
    console.log(`epss: ${scores.length} scores from ${date}`);
    return { date };
  },
};

const releases: Source = {
  ...sourceInfo.releases,
  async run(sql) {
    const lines = await fetchReleaseLines();
    await sql.begin(async (tx) => {
      await tx`delete from release_lines`;
      await tx`insert into release_lines select * from jsonb_populate_recordset(null::release_lines, ${toJson(lines)}::text::jsonb)`;
    });
    await rebuildReleaseNews(sql);
    console.log(`releases: ${lines.length} release lines`);
    return { tools: toolsHash };
  },
};

export const sources: Source[] = [releases, exploited, epss, github, cve];

/** Whether it's time to run a source. One that failed is tried again sooner, and a new tool list can't wait. */
export async function isDue(sql: Sql, source: Source, now = Date.now()): Promise<boolean> {
  const [row] =
    await sql`select checked_at, error, cursor ->> 'tools' as tools from sources where name = ${source.name}`;
  if (!row?.checked_at) return true;
  if (row.error === null && row.tools !== null && row.tools !== toolsHash) return true;
  const wait = row.error === null ? source.every : Math.min(source.every, RETRY);
  return now - row.checked_at.getTime() >= wait;
}

/** Runs one source and records how it went. Never throws, so one broken source can't stop the others. */
export async function runSource(sql: Sql, source: Source): Promise<boolean> {
  await sql`insert into sources (name) values (${source.name}) on conflict do nothing`;
  const [row] = await sql`select cursor from sources where name = ${source.name}`;
  // checked_at is set only once a run ends, so one that gets interrupted is still due.
  try {
    // The cursor moves only after everything is saved, so a crash repeats work instead of losing it.
    const cursor = await source.run(sql, row!.cursor);
    await sql`
      update sources set checked_at = now(), succeeded_at = now(), error = null, cursor = ${JSON.stringify(cursor)}::text::jsonb
      where name = ${source.name}`;
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${source.name}: failed:`, error);
    await sql`update sources set checked_at = now(), error = ${message} where name = ${source.name}`;
    return false;
  }
}

// node src/collector/collect.ts [source...] runs sources once, without waiting for the schedule.
if (import.meta.main) {
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((name) => !sources.some((source) => source.name === name));
  if (unknown.length > 0) {
    console.error(`Unknown source: ${unknown.join(", ")}. Choose from ${sources.map(({ name }) => name).join(", ")}.`);
    process.exit(1);
  }
  const sql = connect();
  await migrate(sql);
  let ok = true;
  for (const source of sources) {
    if (wanted.length === 0 || wanted.includes(source.name)) ok = (await runSource(sql, source)) && ok;
  }
  await sql.end();
  process.exit(ok ? 0 : 1);
}
