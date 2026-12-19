import type { Advisory, AffectedProduct, Link } from "../shared/advisory.ts";
import { cleanLinks, isKnown } from "../shared/advisory.ts";
import { daysAgo } from "../shared/dates.ts";
import type { Sql } from "../shared/db.ts";
import { toolVersions } from "../shared/tools.ts";
import type { ReleaseLine } from "./sources/endoflife.ts";
import { HISTORY_DAYS, toJson } from "./store.ts";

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

async function saveAlerts(sql: Sql, built: BuiltAlert[]) {
  if (built.length === 0) return;
  const ids = built.map(({ alert }) => alert.id);
  await sql.begin(async (tx) => {
    // created_at is left out, so it keeps the time we first had the alert.
    await tx`
      insert into alerts (id, kind, title, description, cve, severity, cvss_score, cvss_vector, weakness, publisher, published, links, updated_at)
      select id, kind, title, description, cve, severity, cvss_score, cvss_vector, weakness, publisher, published, links, updated_at
      from jsonb_populate_recordset(null::alerts, ${toJson(built.map(({ alert }) => alert))}::text::jsonb)
      on conflict (id) do update set
        kind = excluded.kind, title = excluded.title, description = excluded.description, cve = excluded.cve,
        severity = excluded.severity, cvss_score = excluded.cvss_score, cvss_vector = excluded.cvss_vector,
        weakness = excluded.weakness, publisher = excluded.publisher, published = excluded.published,
        links = excluded.links, updated_at = excluded.updated_at`;
    await tx`delete from alert_tools where alert_id in ${tx(ids)}`;
    const links = built.flatMap(({ alert, tools }) => tools.map((tool) => ({ alert_id: alert.id, ...tool })));
    await tx`insert into alert_tools select * from jsonb_populate_recordset(null::alert_tools, ${toJson(links)}::text::jsonb)`;
  });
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
    await saveAlerts(
      sql,
      [...groups.values()].map((group) => mergeAdvisories(group as unknown as Advisory[])),
    );
    const gone = batch.filter((key) => !groups.has(key)).map((key) => key.toLowerCase());
    if (gone.length > 0) await sql`delete from alerts where kind = 'vulnerability' and id in ${sql(gone)}`;
  }
}

export async function rebuildReleaseNews(sql: Sql) {
  const lines = await sql<ReleaseLine[]>`select * from release_lines`;
  const built = releaseAlerts(lines);
  await saveAlerts(sql, built);
  // Older releases stay. Only news about a date that has since changed goes.
  const ids = built.map(({ alert }) => alert.id);
  await sql`
    delete from alerts where (kind = 'end-of-life' or kind = 'release' and published >= ${daysAgo(HISTORY_DAYS)})
      and id <> all(${ids})`;
}
