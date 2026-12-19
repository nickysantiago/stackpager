export type Severity = "critical" | "high" | "medium" | "low";
export type NewsKind = "end-of-life" | "release" | "incident";

/** An alert in a list, as the API sends it. */
export type Alert = {
  id: string;
  kind: "vulnerability" | NewsKind;
  title: string;
  /** The start of the description. May be cut off, and may contain Markdown. */
  summary: string;
  cve: string | null;
  /** Null when nobody has rated the vulnerability yet. Always null for news. */
  severity: Severity | null;
  cvss: number | null;
  /** ISO date, no time. */
  published: string;
  /** Whether CISA lists it as used by attackers. */
  exploited: boolean;
  /** The tools it affects, limited to the ones in your stacks when it comes from a stack. */
  toolIds: string[];
  /** What to do, in a few words. */
  action: string;
};

/** A stretch of versions. `from` and `through` are included, `after` and `before` are not. */
export type VersionRange = { affected: boolean; from?: string; after?: string; before?: string; through?: string };

export type AffectedProduct = {
  name: string;
  package?: string;
  /** Empty when the source doesn't say. */
  versions: VersionRange[];
  /** True when versions outside every range are affected too. */
  othersAffected?: boolean;
  fixed: string[];
};

export type AlertLink = { url: string; kind: "advisory" | "patch" | "article" | "other" };

/** Everything about one alert, for its own page. */
export type AlertDetail = Omit<Alert, "summary" | "exploited" | "toolIds" | "action"> & {
  description: string;
  cvssVector: string | null;
  weakness: { id: string; name: string } | null;
  publisher: string | null;
  /** ISO timestamp. */
  updated: string;
  links: AlertLink[];
  /** Chance of exploitation in the next 30 days, and its rank among all scored CVEs. Both 0 to 1. */
  epss: { probability: number; percentile: number; date: string } | null;
  exploited: { since: string; ransomware: boolean } | null;
  tools: { id: string; action: string; affected: AffectedProduct[] }[];
};

export const severities: Severity[] = ["critical", "high", "medium", "low"];

export const severityLabels: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const newsLabels: Record<NewsKind, string> = {
  "end-of-life": "End of life",
  release: "New release",
  incident: "Incident",
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** Takes a date, or a timestamp of which only the date is shown. */
export function formatDate(iso: string) {
  return dateFormat.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}
