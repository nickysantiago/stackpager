export type Severity = "critical" | "high" | "medium" | "low";
/** From worst to least. */
export const SEVERITIES: string[] = ["critical", "high", "medium", "low"] satisfies Severity[];

/**
 * A stretch of versions. `from` and `through` are included, `after` and `before`
 * are not. A missing bound means there is none.
 */
export type VersionRange = { affected: boolean; from?: string; after?: string; before?: string; through?: string };

export type AffectedProduct = {
  toolId: string;
  /** The package or product, as the source names it. */
  name: string;
  /** For an operating system, the package that the versions belong to. */
  package?: string;
  /** Empty when the source doesn't say, or says it in a way we can't read. */
  versions: VersionRange[];
  /** True when versions outside every range are affected too. Without any ranges, that's all of them. */
  othersAffected?: boolean;
  /** Versions with the fix. */
  fixed: string[];
};

/** Whether we know which versions are affected. */
export const isKnown = ({ versions, othersAffected }: Pick<AffectedProduct, "versions" | "othersAffected">) =>
  versions.length > 0 || othersAffected === true;

export type Link = { url: string; kind: "advisory" | "patch" | "article" | "other" };

export type Advisory = {
  source: "github" | "cve";
  id: string;
  cve: string | null;
  title: string;
  description: string;
  severity: Severity | null;
  cvssScore: number | null;
  cvssVector: string | null;
  weakness: { id: string; name: string } | null;
  publisher: string;
  /** Date without a time. */
  published: string;
  updated: string;
  links: Link[];
  affected: AffectedProduct[];
};

export function severityFromScore(score: number): Severity | null {
  if (score >= 9) return "critical";
  if (score >= 7) return "high";
  if (score >= 4) return "medium";
  return score > 0 ? "low" : null;
}

/** Links end up in pages and emails, so anything but http and https is dropped, as are repeats. */
export function cleanLinks(links: Link[]): Link[] {
  const seen = new Set<string>();
  return links.filter(({ url }) => {
    if (!/^https?:\/\//i.test(url) || !URL.canParse(url) || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

const VERSION = String.raw`v?\d[\w.+~:-]*`;
const COMPARISON = new RegExp(`^(<=|>=|<|>|==?)?\\s*(${VERSION})$`);
const SPAN = new RegExp(String.raw`^v?(\d+(?:\.\w+)+)\s*(?:-|–|to|through)\s*v?(\d+(?:\.\w+)+)$`);

/**
 * Reads version text such as ">= 15.0.0, < 15.2.3", "3.1.0" or "8.0.0-8.0.44".
 * Returns null if any part is unclear, because half a range would be wrong.
 */
export function parseVersionText(text: string): VersionRange | null {
  const trimmed = text.trim();
  if (trimmed === "*") return { affected: true };
  const span = SPAN.exec(trimmed);
  if (span) return { affected: true, from: span[1]!, through: span[2]! };

  const range: VersionRange = { affected: true };
  for (const part of trimmed.split(",")) {
    const match = COMPARISON.exec(part.trim());
    if (!match) return null;
    const [, operator = "=", version] = match;
    if (operator === "<") range.before = version!;
    else if (operator === "<=") range.through = version!;
    else if (operator === ">") range.after = version!;
    else if (operator === ">=") range.from = version!;
    else range.from = range.through = version!;
  }
  return range;
}
