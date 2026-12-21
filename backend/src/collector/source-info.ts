// Where alerts come from. The collector checks each source, and the API reports
// how that's going.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export type SourceInfo = {
  name: string;
  label: string;
  /** How often to check. */
  every: number;
};

export const sourceInfo = {
  releases: { name: "releases", label: "endoflife.date", every: 12 * HOUR },
  exploited: { name: "exploited", label: "CISA exploited vulnerabilities", every: HOUR },
  epss: { name: "epss", label: "Exploit probability (EPSS)", every: 6 * HOUR },
  github: { name: "github", label: "GitHub Advisories", every: 15 * MINUTE },
  cve: { name: "cve", label: "CVE list", every: 30 * MINUTE },
} satisfies Record<string, SourceInfo>;
