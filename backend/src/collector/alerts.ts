import type { Advisory, AffectedProduct, Link } from "../shared/advisory.ts";
import { cleanLinks, isKnown } from "../shared/advisory.ts";
import { daysAgo } from "../shared/dates.ts";
import type { Queryable, Sql } from "../shared/db.ts";
import { toolVersions } from "../shared/tools.ts";
import type { ReleaseLine } from "./sources/endoflife.ts";
import { HISTORY_DAYS, raiseDataVersion, toJson } from "./store.ts";

type AlertRow = {
  id: string;
  kind: "vulnerability" | "end-of-life" | "release";
  title: string;
  description: string;
  cve: string | null;
  severity: string | null;
  cvss_score: number | null;
  cvss_vector: string | null;
  weakness: { id: string; name: string } | null;
  publisher: string | null;
  published: string;
  links: Link[];
  updated_at: string;
};

export type BuiltAlert = { alert: AlertRow; tools: { tool_id: string; affected: Omit<AffectedProduct, "toolId">[] }[] };

/** Combines what each source says about the same vulnerability into one alert. */
export function mergeAdvisories(advisories: Advisory[]): BuiltAlert {
  const github = advisories.find(({ source }) => source === "github");
  const cve = advisories.find(({ source }) => source === "cve");
  const main = (cve ?? github)!;
  // GitHub's titles are written for people. Its descriptions are long and full of Markdown.
  const title = github?.title ?? main.title;
  const scored =
    [cve, github].find((advisory) => advisory?.cvssScore) ??
    [cve, github].find((advisory) => advisory?.severity) ??
    main;

  const byTool = new Map<string, Omit<AffectedProduct, "toolId">[]>();
  // GitHub lists the packages people install, so for a tool it covers, its versions win.
  for (const { affected } of [github, cve].filter((advisory) => advisory !== undefined)) {
    for (const [toolId, products] of Map.groupBy(affected, (product) => product.toolId)) {
      const known = byTool.get(toolId)?.some(isKnown);
      if (!known)
        byTool.set(
          toolId,
          products.map(({ toolId: _, ...product }) => product),
        );
    }
  }

  return {
    alert: {
      id: (main.cve ?? main.id).toLowerCase(),
      kind: "vulnerability",
      title,
      description: main.description,
      cve: main.cve,
      severity: scored.severity,
      cvss_score: scored.cvssScore,
      cvss_vector: scored.cvssVector,
      weakness: cve?.weakness ?? github?.weakness ?? null,
      publisher: main.publisher,
      published: advisories.map(({ published }) => published).sort()[0]!,
      links: cleanLinks([...(github?.links ?? []), ...(cve?.links ?? [])]),
      updated_at: advisories
        .map(({ updated }) => new Date(updated).toISOString())
        .sort()
        .at(-1)!,
    },
    tools: [...byTool].map(([tool_id, affected]) => ({ tool_id, affected })),
  };
}

/** Which versions the news is about, in the same form as a vulnerability's affected versions. */
function affectedByNews(
  { tool_id: toolId, name, label }: ReleaseLine,
  kind: "end-of-life" | "release",
): Omit<AffectedProduct, "toolId"> {
  if (toolVersions[toolId] === "named")
    return kind === "release"
      ? { name: toolId, versions: [], fixed: [] }
      : { name: label, versions: [], othersAffected: true, fixed: [] };
  if (!/^\d+(\.\d+)*$/.test(name)) return { name: label, versions: [], fixed: [] };
  return {
    name: label,
    versions: [
      kind === "release" ? { affected: true, before: name } : { affected: true, from: name, through: `${name}.*` },
    ],
    fixed: [],
  };
}

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const readableDate = (day: string) => dateFormat.format(new Date(`${day}T00:00:00Z`));

/**
 * News about release lines. Releases are news for a year. The end of support
 * stays relevant for as long as someone runs that version.
 */
export function releaseAlerts(lines: ReleaseLine[], today = daysAgo(0)): BuiltAlert[] {
  const start = daysAgo(HISTORY_DAYS, new Date(today));
  const isPast = (day: string | null): day is string => day !== null && day <= today;
  const build = (
    line: ReleaseLine,
    kind: "end-of-life" | "release",
    published: string,
    title: string,
    description: string,
  ): BuiltAlert => ({
    alert: {
      id: `${line.tool_id}-${line.name}-${kind}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      kind,
      title,
      description,
      cve: null,
      severity: null,
      cvss_score: null,
      cvss_vector: null,
      weakness: null,
      publisher: "endoflife.date",
      published,
      links: cleanLinks([{ url: line.link, kind: "other" }]),
      updated_at: `${published}T00:00:00.000Z`,
    },
    tools: [{ tool_id: line.tool_id, affected: [affectedByNews(line, kind)] }],
  });

  return lines.flatMap((line) => {
    const alerts: BuiltAlert[] = [];
    if (isPast(line.released) && line.released >= start) {
      const ends = line.support_ends ? ` Support ends on ${readableDate(line.support_ends)}.` : "";
      alerts.push(
        build(
          line,
          "release",
          line.released,
          `${line.label} released`,
          `${line.label} came out on ${readableDate(line.released)}.${ends}`,
        ),
      );
    }
    if (isPast(line.support_ends)) {
      const last = line.latest ? ` The latest release is ${line.latest}.` : "";
      alerts.push(
        build(
          line,
          "end-of-life",
          line.support_ends,
          `${line.label} is no longer supported`,
          `Support ended on ${readableDate(line.support_ends)}, so new security fixes may not come.${last}`,
        ),
      );
    }
    return alerts;
  });
}

/**
 * Saves alerts and the tools they're about, and returns how many rows changed.
 * Sources often repeat what we already have, which doesn't count.
 */
async function saveAlerts(tx: Queryable, built: BuiltAlert[]): Promise<number> {
  if (built.length === 0) return 0;
  // created_at is left out, so it keeps the time we first had the alert.
  const alerts = await tx`
    insert into alerts (id, kind, title, description, cve, severity, cvss_score, cvss_vector, weakness, publisher, published, links, updated_at)
    select id, kind, title, description, cve, severity, cvss_score, cvss_vector, weakness, publisher, published, links, updated_at
    from jsonb_populate_recordset(null::alerts, ${toJson(built.map(({ alert }) => alert))}::text::jsonb)
    on conflict (id) do update set
      kind = excluded.kind, title = excluded.title, description = excluded.description, cve = excluded.cve,
      severity = excluded.severity, cvss_score = excluded.cvss_score, cvss_vector = excluded.cvss_vector,
      weakness = excluded.weakness, publisher = excluded.publisher, published = excluded.published,
      links = excluded.links, updated_at = excluded.updated_at
    where (alerts.kind, alerts.title, alerts.description, alerts.cve, alerts.severity, alerts.cvss_score, alerts.cvss_vector,
        alerts.weakness, alerts.publisher, alerts.published, alerts.links, alerts.updated_at)
      is distinct from (excluded.kind, excluded.title, excluded.description, excluded.cve, excluded.severity, excluded.cvss_score,
        excluded.cvss_vector, excluded.weakness, excluded.publisher, excluded.published, excluded.links, excluded.updated_at)`;
  const links = toJson(built.flatMap(({ alert, tools }) => tools.map((tool) => ({ alert_id: alert.id, ...tool }))));
  const removed = await tx`
    delete from alert_tools where alert_id in ${tx(built.map(({ alert }) => alert.id))} and (alert_id, tool_id) not in
      (select alert_id, tool_id from jsonb_populate_recordset(null::alert_tools, ${links}::text::jsonb))`;
  const linked = await tx`
    insert into alert_tools select * from jsonb_populate_recordset(null::alert_tools, ${links}::text::jsonb)
    on conflict (alert_id, tool_id) do update set affected = excluded.affected
    where alert_tools.affected is distinct from excluded.affected`;
  return alerts.count + removed.count + linked.count;
}

/** Rebuilds the alerts for these CVE or advisory ids, removing any that no source backs any more. */
export async function rebuildVulnerabilities(sql: Sql, keys: string[]) {
  const unique = [...new Set(keys)];
  for (let start = 0; start < unique.length; start += 500) {
    const batch = unique.slice(start, start + 500);
    const rows = await sql`
      select source, id, cve, title, description, severity, cvss_score as "cvssScore", cvss_vector as "cvssVector",
        weakness, publisher, published, updated, links, affected, coalesce(cve, id) as key
      from advisories where coalesce(cve, id) in ${sql(batch)}`;
    const groups = Map.groupBy(rows, (row) => row.key as string);
    const built = [...groups.values()].map((group) => mergeAdvisories(group as unknown as Advisory[]));
    const gone = batch.filter((key) => !groups.has(key)).map((key) => key.toLowerCase());
    await sql.begin(async (tx) => {
      let changes = await saveAlerts(tx, built);
      if (gone.length > 0)
        changes += (await tx`delete from alerts where kind = 'vulnerability' and id in ${tx(gone)}`).count;
      if (changes > 0) await raiseDataVersion(tx);
    });
  }
}

export async function rebuildReleaseNews(sql: Sql) {
  const lines = await sql<ReleaseLine[]>`select * from release_lines`;
  const built = releaseAlerts(lines);
  const ids = built.map(({ alert }) => alert.id);
  await sql.begin(async (tx) => {
    const saved = await saveAlerts(tx, built);
    // Older releases stay. Only news about a date that has since changed goes.
    const removed = await tx`
      delete from alerts where (kind = 'end-of-life' or kind = 'release' and published >= ${daysAgo(HISTORY_DAYS)})
        and id <> all(${ids})`;
    if (saved + removed.count > 0) await raiseDataVersion(tx);
  });
}
