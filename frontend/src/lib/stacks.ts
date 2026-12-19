import {
  type Alert,
  type NewsKind,
  type Severity,
  meetsSeverity,
  sampleAlerts,
  worstSeverity,
} from "./alerts";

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
  rules: AlertRules;
  paused: boolean;
  /** Alerts someone has marked as handled. */
  handled: string[];
};

export type StackStatus = Severity | "clear" | "paused";

/** Stand-in for the signed-in user until there is real auth. */
export const account = { id: "demo", name: "Demo account", email: "you@example.com" };

export const defaultRules: AlertRules = {
  emails: [account.email],
  minSeverity: "high",
  news: ["end-of-life", "incident"],
  timing: "instant",
};

export const sampleStacks: Stack[] = [
  {
    id: "storefront",
    name: "Storefront",
    toolIds: ["react", "nextjs", "nodejs", "postgresql", "redis", "auth0", "github-actions", "linux"],
    rules: defaultRules,
    paused: false,
    handled: ["cve-2025-32463", "cve-2025-47275", "cve-2025-29927", "cve-2025-30066", "cve-2025-1094", "cve-2025-23083"],
  },
  {
    id: "reporting-api",
    name: "Reporting API",
    toolIds: ["fastapi", "mongodb", "entra-id", "gitlab-ci", "ubuntu", "docker"],
    rules: { ...defaultRules, timing: "daily" },
    paused: false,
    handled: ["cve-2024-6678"],
  },
  {
    id: "back-office",
    name: "Back office",
    toolIds: ["django", "mysql", "okta", "jenkins", "debian", "nginx"],
    rules: { ...defaultRules, news: ["end-of-life", "incident", "release"] },
    paused: false,
    handled: ["cve-2025-64459", "cve-2024-23897"],
  },
  {
    id: "legacy-intranet",
    name: "Legacy intranet",
    toolIds: ["aspnet", "sql-server", "windows"],
    rules: defaultRules,
    paused: true,
    handled: [],
  },
];

/** Whether these settings let the alert through, for a stack that uses the tool. */
export function passesRules(alert: Alert, rules: AlertRules) {
  return alert.kind === "vulnerability"
    ? meetsSeverity(alert.severity, rules.minSeverity)
    : rules.news.includes(alert.kind);
}

export function matchAlerts(toolIds: string[], rules: AlertRules): Alert[] {
  return sampleAlerts.filter((alert) => toolIds.includes(alert.toolId) && passesRules(alert, rules));
}

export function stackAlerts(stack: Stack) {
  const all = matchAlerts(stack.toolIds, stack.rules);
  return { all, open: all.filter((alert) => !stack.handled.includes(alert.id)) };
}

/** News never changes a stack's status. Only open vulnerabilities do. */
export function stackStatus(stack: Stack): StackStatus {
  if (stack.paused) return "paused";
  return worstSeverity(stackAlerts(stack).open) ?? "clear";
}
