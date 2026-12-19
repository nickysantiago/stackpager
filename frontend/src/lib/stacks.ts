import type { NewsKind, Severity } from "./alerts";

export type AlertRules = {
  emails: string[];
  minSeverity: Severity;
  news: NewsKind[];
  timing: "instant" | "daily";
};

export type Stack = {
  id: string;
  name: string;
  toolIds: string[];
  /** The version of each tool, by tool id. Optional, so many are missing. */
  versions: Record<string, string>;
  /** Without a version, alerts from before this date are left out. By tool id. */
  since: Record<string, string>;
  rules: AlertRules;
  paused: boolean;
  /** Alerts someone has marked as handled. */
  handled: string[];
};

/** "unrated" means open vulnerabilities that nobody has rated yet. */
export type StackStatus = Severity | "unrated" | "clear" | "paused";

/** Stand-in for the signed-in user until there is real auth. */
export const account = { id: "demo", name: "Demo account", email: "you@example.com" };

export const defaultRules: AlertRules = {
  emails: [account.email],
  minSeverity: "high",
  news: ["end-of-life", "incident"],
  timing: "instant",
};

/**
 * When watching a tool starts. The last month is included, so a new stack shows
 * what's recent without a year of alerts that were probably dealt with already.
 */
export function startDate() {
  return new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
}

/** Keeps the start date of tools that were already there. */
export function startDates(toolIds: string[], known: Record<string, string> = {}) {
  return Object.fromEntries(toolIds.map((id) => [id, known[id] ?? startDate()]));
}

/** Stacks saved before versions existed don't have every field. */
export type SavedStack = Omit<Stack, "versions" | "since"> & Partial<Pick<Stack, "versions" | "since">>;

export function completeStack(saved: SavedStack): Stack {
  return { ...saved, versions: saved.versions ?? {}, since: startDates(saved.toolIds, saved.since) };
}

export const sampleStacks: SavedStack[] = [
  {
    id: "storefront",
    name: "Storefront",
    toolIds: ["react", "nextjs", "nodejs", "postgresql", "redis", "auth0", "github-actions", "linux"],
    versions: {
      react: "19.3.1",
      nextjs: "16.5.3",
      nodejs: "24.22.3",
      postgresql: "18.6",
      redis: "8.12.2",
      linux: "6.12.122",
    },
    rules: defaultRules,
    paused: false,
    handled: [],
  },
  {
    id: "reporting-api",
    name: "Reporting API",
    toolIds: ["fastapi", "mongodb", "entra-id", "gitlab-ci", "ubuntu", "docker"],
    versions: { mongodb: "8.0.24", "gitlab-ci": "19.7.0", ubuntu: "24.04" },
    rules: { ...defaultRules, timing: "daily" },
    paused: false,
    handled: [],
  },
  {
    id: "back-office",
    name: "Back office",
    toolIds: ["django", "mysql", "okta", "jenkins", "debian", "nginx"],
    versions: { django: "6.1.4", mysql: "8.4.9", jenkins: "2.580.2", debian: "13", nginx: "1.30.4" },
    rules: { ...defaultRules, news: ["end-of-life", "incident", "release"] },
    paused: false,
    handled: [],
  },
  {
    id: "legacy-intranet",
    name: "Legacy intranet",
    toolIds: ["aspnet", "sql-server", "windows"],
    versions: { aspnet: "8.0.10", "sql-server": "2019", windows: "Server 2019" },
    rules: defaultRules,
    paused: true,
    handled: [],
  },
];

/** What the API needs to find a stack's alerts. Names and email addresses stay in the browser. */
export function toMatchInput({ id, toolIds, versions, since, rules, paused, handled }: Stack) {
  return {
    id,
    tools: toolIds.map((toolId) => ({ id: toolId, version: versions[toolId] ?? "", since: since[toolId] ?? "" })),
    minSeverity: rules.minSeverity,
    news: rules.news,
    paused,
    handled,
  };
}

export type Week = {
  /** First day, as an ISO date. */
  start: string;
  count: number;
  worst: Severity | null;
  /** The most severe ones. */
  top: { title: string; severity: Severity | null }[];
};

export type StackSummary = { open: number; openVulnerabilities: number; worst: Severity | null; weeks: Week[] };

/** News never changes a stack's status. Only open vulnerabilities do. Null while that's not known. */
export function stackStatus(stack: Stack, summary: StackSummary | undefined): StackStatus | null {
  if (stack.paused) return "paused";
  if (!summary) return null;
  return summary.worst ?? (summary.openVulnerabilities > 0 ? "unrated" : "clear");
}
