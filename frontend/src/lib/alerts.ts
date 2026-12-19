/**
 * Sample alerts. The advisories and dates are real, checked against cve.org,
 * but nothing here is live. Replace this module with API calls once the
 * backend exists.
 */

export type Severity = "critical" | "high" | "medium" | "low";
export type NewsKind = "end-of-life" | "release" | "incident";

type AlertBase = {
  id: string;
  toolId: string;
  title: string;
  summary: string;
  action: string;
  /** ISO date, no time. */
  published: string;
};

export type VulnerabilityAlert = AlertBase & {
  kind: "vulnerability";
  cve: string;
  cvss: number;
  severity: Severity;
};

export type NewsAlert = AlertBase & { kind: NewsKind };

export type Alert = VulnerabilityAlert | NewsAlert;

/** The sample data is frozen at this date, so "past year" stays meaningful. */
export const SAMPLE_TODAY = "2025-12-20";

export const severities: Severity[] = ["critical", "high", "medium", "low"];

export const severityLabels: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const newsLabels: Record<NewsKind, string> = {
  "end-of-life": "End of life",
  release: "Major release",
  incident: "Incident",
};

const severityRank: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function meetsSeverity(severity: Severity, minimum: Severity) {
  return severityRank[severity] >= severityRank[minimum];
}

export function worstSeverity(alerts: Alert[]): Severity | null {
  return severities.find((s) => alerts.some((a) => a.kind === "vulnerability" && a.severity === s)) ?? null;
}

function severityFromCvss(cvss: number): Severity {
  if (cvss >= 9) return "critical";
  if (cvss >= 7) return "high";
  if (cvss >= 4) return "medium";
  return "low";
}

function cve(
  id: string,
  toolId: string,
  cvss: number,
  published: string,
  title: string,
  summary: string,
  action: string,
): VulnerabilityAlert {
  return {
    id: id.toLowerCase(),
    kind: "vulnerability",
    cve: id,
    toolId,
    cvss,
    severity: severityFromCvss(cvss),
    published,
    title,
    summary,
    action,
  };
}

const unsorted: Alert[] = [
  cve(
    "CVE-2025-14847", "mongodb", 8.7, "2025-12-19",
    "Memory disclosure through zlib compression",
    "Unauthenticated clients can read uninitialized heap memory by sending malformed compressed headers.",
    "Upgrade to 8.2.3, 8.0.17 or 7.0.28",
  ),
  cve(
    "CVE-2025-55182", "react", 10, "2025-12-03",
    "Remote code execution in React Server Components",
    "Server Function endpoints deserialize request payloads unsafely, so attackers can run code without signing in.",
    "Upgrade to 19.0.1, 19.1.2 or 19.2.1",
  ),
  cve(
    "CVE-2025-66412", "angular", 8.5, "2025-12-01",
    "Stored XSS in the template compiler",
    "SVG animation, SVG URL and MathML attributes bypass Angular's built-in sanitization.",
    "Upgrade to 21.0.2, 20.3.15 or 19.2.17",
  ),
  cve(
    "CVE-2025-64459", "django", 9.1, "2025-11-05",
    "SQL injection through the _connector argument",
    "QuerySet.filter(), exclude(), get() and Q() accept a crafted dictionary that reaches the query unescaped.",
    "Upgrade to 5.2.8, 5.1.14 or 4.2.26",
  ),
  cve(
    "CVE-2025-55315", "aspnet", 9.9, "2025-10-14",
    "HTTP request smuggling in ASP.NET Core",
    "Inconsistent parsing of requests lets an attacker bypass a security feature over the network.",
    "Install the October 2025 .NET updates",
  ),
  cve(
    "CVE-2025-49844", "redis", 10, "2025-10-03",
    "Lua use-after-free can lead to code execution",
    "An authenticated user can run a crafted Lua script that escapes the sandbox. Every version with Lua scripting is affected.",
    "Upgrade to 8.2.2, or block EVAL and EVALSHA",
  ),
  cve(
    "CVE-2025-41249", "spring-boot", 7.5, "2025-09-16",
    "Spring Framework can miss security annotations",
    "Annotations on methods with generic supertypes may not resolve, which can skip @EnableMethodSecurity checks.",
    "Upgrade Spring Framework to a patched release",
  ),
  cve(
    "CVE-2025-43300", "macos", 10, "2025-08-21",
    "Memory corruption when processing images",
    "A malicious image file can trigger an out-of-bounds write. Apple has reports of targeted exploitation.",
    "Update to macOS 15.6.1, 14.7.8 or 13.7.8",
  ),
  cve(
    "CVE-2025-32463", "linux", 9.3, "2025-06-30",
    "Local users can get root through sudo --chroot",
    "sudo reads nsswitch.conf from a directory the user controls when the --chroot option is used.",
    "Upgrade sudo to 1.9.17p1",
  ),
  cve(
    "CVE-2025-47275", "auth0", 9.1, "2025-05-15",
    "Session cookies can be brute forced in Auth0-PHP",
    "Apps that use the PHP SDK with CookieStore have authentication tags short enough to guess.",
    "Upgrade Auth0-PHP to 8.14.0 and rotate the cookie key",
  ),
  cve(
    "CVE-2025-47278", "flask", 1.8, "2025-05-13",
    "Sessions signed with a fallback key",
    "Flask 3.1.0 signs with the last fallback key instead of the current one.",
    "Upgrade to 3.1.1",
  ),
  cve(
    "CVE-2025-32388", "svelte", 5.4, "2025-04-15",
    "XSS through search parameter names in SvelteKit",
    "Affects server load functions that iterate over every entry in url.searchParams.",
    "Upgrade SvelteKit to 2.20.6",
  ),
  cve(
    "CVE-2025-29824", "windows", 7.8, "2025-04-08",
    "Privilege escalation in the log file driver",
    "A use-after-free in the Common Log File System driver lets a local user gain higher privileges.",
    "Install the April 2025 Windows updates",
  ),
  cve(
    "CVE-2025-1974", "kubernetes", 9.8, "2025-03-24",
    "Code execution in the ingress-nginx controller",
    "Anyone with access to the pod network can run code in the controller and read the Secrets it can reach.",
    "Upgrade ingress-nginx to 1.12.1 or 1.11.5",
  ),
  cve(
    "CVE-2025-29927", "nextjs", 9.1, "2025-03-21",
    "Authorization bypass in middleware",
    "Requests with a crafted x-middleware-subrequest header skip checks that run in middleware.",
    "Upgrade to 15.2.3, 14.2.25, 13.5.9 or 12.3.5",
  ),
  cve(
    "CVE-2025-30066", "github-actions", 8.6, "2025-03-15",
    "Compromised tj-actions/changed-files action",
    "Attackers repointed existing tags at code that prints CI secrets to the workflow logs.",
    "Upgrade to v46 and rotate any exposed secrets",
  ),
  cve(
    "CVE-2025-27610", "rails", 7.5, "2025-03-10",
    "Rack::Static can serve files it should not",
    "Encoded path traversal exposes other files under the configured root directory.",
    "Upgrade Rack to 3.1.12, 3.0.14 or 2.2.13",
  ),
  cve(
    "CVE-2025-1094", "postgresql", 8.1, "2025-02-13",
    "SQL injection through libpq quoting functions",
    "Text that fails encoding validation is not escaped properly when the result is passed to psql.",
    "Upgrade to 17.3, 16.7, 15.11, 14.16 or 13.19",
  ),
  cve(
    "CVE-2025-23083", "nodejs", 7.7, "2025-01-22",
    "Permission model bypass through worker threads",
    "diagnostics_channel exposes internal workers, which can be reused to get around --permission.",
    "Install the January 2025 security release",
  ),
  cve(
    "CVE-2024-8698", "keycloak", 7.7, "2024-09-19",
    "Privilege escalation through SAML responses",
    "Signature checks trust the position of the signature in the document instead of the element it refers to.",
    "Upgrade to a patched Keycloak release",
  ),
  cve(
    "CVE-2024-6678", "gitlab-ci", 9.9, "2024-09-12",
    "Pipelines can be triggered as another user",
    "Under certain conditions an attacker can start a pipeline as any user on the instance.",
    "Upgrade to 17.3.2, 17.2.5 or 17.1.7",
  ),
  cve(
    "CVE-2024-23897", "jenkins", 9.8, "2024-01-24",
    "Arbitrary file read through the Jenkins CLI",
    "The command parser replaces an @ path with the contents of the file, with no sign-in needed.",
    "Upgrade to 2.442 or LTS 2.426.3",
  ),
  {
    id: "django-6-0",
    kind: "release",
    toolId: "django",
    title: "Django 6.0 released",
    summary: "The first release in the 6.x series. Django 5.2 stays supported as the long-term release.",
    action: "Read the release notes before upgrading",
    published: "2025-12-03",
  },
  {
    id: "postgresql-13-eol",
    kind: "end-of-life",
    toolId: "postgresql",
    title: "PostgreSQL 13 is no longer supported",
    summary: "Version 13 gets no more security fixes.",
    action: "Move to a supported major version",
    published: "2025-11-13",
  },
  {
    id: "dotnet-10",
    kind: "release",
    toolId: "aspnet",
    title: ".NET 10 released",
    summary: "A long-term support release that includes ASP.NET Core 10.",
    action: "Plan the move from .NET 8 or 9",
    published: "2025-11-11",
  },
  {
    id: "windows-10-eol",
    kind: "end-of-life",
    toolId: "windows",
    title: "Windows 10 support has ended",
    summary: "Security updates stop for devices outside the extended updates program.",
    action: "Move to Windows 11 or enroll in extended updates",
    published: "2025-10-14",
  },
  {
    id: "postgresql-18",
    kind: "release",
    toolId: "postgresql",
    title: "PostgreSQL 18 released",
    summary: "The yearly major release. It needs a dump and restore or pg_upgrade.",
    action: "Read the release notes before upgrading",
    published: "2025-09-25",
  },
  {
    id: "shai-hulud",
    kind: "incident",
    toolId: "nodejs",
    title: "Self-replicating worm found in npm packages",
    summary: "Compromised packages steal credentials and publish themselves to more packages.",
    action: "Audit recent installs and rotate npm and cloud tokens",
    published: "2025-09-16",
  },
  {
    id: "nodejs-18-eol",
    kind: "end-of-life",
    toolId: "nodejs",
    title: "Node.js 18 is no longer supported",
    summary: "Version 18 gets no more security fixes.",
    action: "Move to a supported LTS release",
    published: "2025-04-30",
  },
];

/** Newest first. */
export const sampleAlerts = [...unsorted].sort((a, b) => b.published.localeCompare(a.published));

export function getAlert(id: string): Alert | undefined {
  return sampleAlerts.find((alert) => alert.id === id);
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(iso: string) {
  return dateFormat.format(new Date(`${iso}T00:00:00Z`));
}
