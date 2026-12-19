import {
  cleanLinks,
  parseVersionText,
  severityFromScore,
  type Advisory,
  type AffectedProduct,
  type Severity,
} from "../../shared/advisory.ts";
import { request } from "../fetch.ts";
import { toolsForPackage, type Ecosystem } from "../../shared/tools.ts";

type GithubAdvisory = {
  ghsa_id: string;
  cve_id: string | null;
  html_url: string;
  summary: string;
  description: string | null;
  severity: string;
  references: string[];
  published_at: string;
  updated_at: string;
  withdrawn_at: string | null;
  vulnerabilities: {
    package: { ecosystem: string; name: string } | null;
    vulnerable_version_range: string | null;
    first_patched_version: string | null;
  }[];
  cvss_severities?: Record<"cvss_v3" | "cvss_v4", { vector_string: string | null; score: number | null } | null>;
  cwes: { cwe_id: string; name: string }[] | null;
};

/** Returns null when the advisory was withdrawn or concerns no tool in the catalog. */
export function parseGithubAdvisory(raw: GithubAdvisory): Advisory | null {
  if (raw.withdrawn_at) return null;

  const affected = new Map<string, AffectedProduct>();
  for (const { package: pkg, vulnerable_version_range: range, first_patched_version: fixed } of raw.vulnerabilities) {
    if (!pkg) continue;
    for (const toolId of toolsForPackage(pkg.ecosystem, pkg.name)) {
      const key = `${toolId}\n${pkg.name}`;
      const product = affected.get(key) ?? { toolId, name: pkg.name, versions: [], fixed: [] };
      const versions = range ? parseVersionText(range) : null;
      if (versions) product.versions.push(versions);
      if (fixed && !product.fixed.includes(fixed)) product.fixed.push(fixed);
      affected.set(key, product);
    }
  }
  if (affected.size === 0) return null;

  const { cvss_v4: v4, cvss_v3: v3 } = raw.cvss_severities ?? {};
  const cvss = [v4, v3].find((metric) => metric?.vector_string && metric.score);
  const rating = raw.severity === "moderate" ? "medium" : raw.severity;
  const weakness = raw.cwes?.[0];
  return {
    source: "github",
    id: raw.ghsa_id,
    cve: raw.cve_id,
    title: raw.summary,
    description: raw.description ?? raw.summary,
    severity: ["critical", "high", "medium", "low"].includes(rating)
      ? (rating as Severity)
      : severityFromScore(cvss?.score ?? 0),
    cvssScore: cvss?.score ?? null,
    cvssVector: cvss?.vector_string ?? null,
    weakness: weakness ? { id: weakness.cwe_id, name: weakness.name } : null,
    publisher: "GitHub",
    published: raw.published_at.slice(0, 10),
    updated: raw.updated_at,
    links: cleanLinks([
      { url: raw.html_url, kind: "advisory" },
      ...raw.references.map((url) => ({
        url,
        kind: /\/(commit|pull|releases\/tag)\//.test(url)
          ? ("patch" as const)
          : /\/security\/advisories\//.test(url)
            ? ("advisory" as const)
            : ("other" as const),
      })),
    ]),
    affected: [...affected.values()],
  };
}

/**
 * Reads reviewed advisories for the given packages. The
 * first load goes by publication date, later ones by what changed.
 */
export async function* fetchGithubAdvisories(
  ecosystem: Ecosystem,
  packages: string[],
  since: { changed: Date } | { published: string },
): AsyncGenerator<GithubAdvisory> {
  const query = new URLSearchParams({
    type: "reviewed",
    ecosystem,
    per_page: "100",
    sort: "updated",
    direction: "desc",
  });
  if (!packages.includes("*")) query.set("affects", packages.join(","));
  // GitHub refuses times with milliseconds.
  if ("changed" in since) query.set("modified", `>=${since.changed.toISOString().slice(0, 19)}Z`);
  else query.set("published", `>=${since.published}`);

  // Works without a token, at 60 requests an hour. A token raises that to 5,000.
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
  };
  if (token) headers.authorization = `Bearer ${token}`;

  let url: string | undefined = `https://api.github.com/advisories?${query}`;
  while (url) {
    const response: Response = await request(url, { headers });
    yield* (await response.json()) as GithubAdvisory[];
    url = /<([^>]+)>; rel="next"/.exec(response.headers.get("link") ?? "")?.[1];
  }
}
