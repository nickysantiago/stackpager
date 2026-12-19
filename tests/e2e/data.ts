// Made-up alerts for the browser tests. seed.ts puts them in the database the
// way the collector would, so the tests run against the real API. The CVE
// numbers are from 2099 so nobody mistakes them for real ones.

/** Dates are relative, because alerts from before a tool was added are left out. */
export function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** The same format as the app shows. */
export function shown(date: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date));
}

type Versions = { version: string; lessThan?: string; status: string }[];
const affected = (version: string, lessThan: string) => ({ version, lessThan, status: "affected" });
const product = (vendor: string, name: string, versions: Versions) => ({
  vendor,
  product: name,
  defaultStatus: "unaffected",
  versions,
});

type Details = {
  title: string;
  days: number;
  products: object[];
  description?: string;
  score?: number;
  vector?: string;
  weakness?: string;
  references?: { url: string; tags?: string[] }[];
};

function cveRecord(id: string, { title, days, products, description, score, vector, weakness, references }: Details) {
  const cvss = { baseScore: score, vectorString: vector };
  return {
    cveMetadata: {
      cveId: id,
      state: "PUBLISHED",
      assignerShortName: "redhat",
      datePublished: `${daysAgo(days)}T08:00:00Z`,
      dateUpdated: `${daysAgo(Math.max(days - 1, 0))}T08:00:00Z`,
    },
    containers: {
      cna: {
        title,
        descriptions: [{ lang: "en", value: description ?? `${title}, in more words.` }],
        affected: products,
        metrics: score ? [vector?.startsWith("CVSS:4.0") ? { cvssV4_0: cvss } : { cvssV3_1: cvss }] : [],
        problemTypes: weakness ? [{ descriptions: [{ cweId: weakness.split(" ")[0], description: weakness }] }] : [],
        references: references ?? [],
      },
    },
  };
}

// What each one means for the sample stacks is in the comments. Storefront runs
// Node.js 24.22.3 and PostgreSQL 18.6, and Reporting API runs MongoDB 8.0.24.

/** Affects Storefront. Has everything an alert can have. */
export const NODE = { id: "cve-2099-1001", cve: "CVE-2099-1001", title: "Request smuggling in the HTTP parser" };
/** Affects Storefront. Rated with CVSS 4, and unlikely to be attacked. */
export const POSTGRES = { id: "cve-2099-1002", cve: "CVE-2099-1002", title: "Type confusion in a query planner" };
/** Fixed in a version that Storefront already has. */
export const POSTGRES_OLD = { id: "cve-2099-1003", cve: "CVE-2099-1003", title: "Buffer overflow in an old release" };
/** The only open alert in Reporting API. */
export const MONGODB = { id: "cve-2099-1004", cve: "CVE-2099-1004", title: "Memory disclosure through compression" };
/** Storefront is affected, but nobody has rated it. */
export const REACT = { id: "cve-2099-1005", cve: "CVE-2099-1005", title: "Markup can be injected through a prop" };
/** Affects Legacy intranet, which is paused. Lists many products. */
export const WINDOWS = {
  id: "cve-2099-1006",
  cve: "CVE-2099-1006",
  title: "Remote code execution in a printer service",
};
/** From before Reporting API added FastAPI, which has no version there. */
export const FASTAPI = { id: "ghsa-aaaa-bbbb-0001", title: "starlette: Slow parsing of long forms" };
/** Affects Storefront, but is below its severity setting. Written in Markdown. */
export const NEXTJS = { id: "ghsa-aaaa-bbbb-0002", title: "Next.js: Cached pages can mix up visitors" };
/** Affects Storefront. */
export const LINUX_END = { id: "linux-6-12-end-of-life", title: "Linux 6.12 is no longer supported" };
/** Storefront has this kind of news turned off. */
export const POSTGRES_RELEASE = { id: "postgresql-19-release", title: "PostgreSQL 19 released" };
/** The only announcement anyone gets. Back office is on Django 6.1.4, and wants to hear about releases. */
export const DJANGO_RELEASE = { id: "django-6-2-release", title: "Django 6.2 released" };
/** Enough for Back office to need a second page. */
export const NGINX_COUNT = 30;
export const nginxTitle = (number: number) => `NGINX flaw number ${number}`;

const windowsNames = ["Windows Server 2016", "Windows Server 2019", "Windows Server 2022", "Windows Server 2025"];
const windowsDesktop = ["Windows 10 Version 22H2", "Windows 11 Version 24H2", "Windows 11 Version 25H2"];

export const cveRecords = [
  cveRecord(NODE.cve, {
    title: NODE.title,
    days: 3,
    score: 9.8,
    vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
    weakness: "CWE-444 Inconsistent Interpretation of HTTP Requests",
    description: "A crafted header lets a second request through.\n\nSee <script>alert(1)</script> for an example.",
    products: [product("nodejs", "node", [affected("24.0.0", "24.24.0"), affected("22.0.0", "22.25.0")])],
    references: [
      { url: "https://nodejs.org/en/blog/vulnerability/made-up", tags: ["vendor-advisory"] },
      { url: "https://nvd.nist.gov/vuln/detail/CVE-2099-1001" },
      { url: "https://example.com/analysis", tags: ["technical-description"] },
      ...Array.from({ length: 8 }, (_, i) => ({ url: `https://github.com/nodejs/node/commit/abcdef${i}0123` })),
    ],
  }),
  cveRecord(POSTGRES.cve, {
    title: POSTGRES.title,
    // As long as the names of functions in real alerts, which have to wrap on a phone.
    description: "query_planner_execute_parallel_append_path() mixes up two types.",
    days: 20,
    score: 8.1,
    vector: "CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N",
    products: [product("postgresql", "postgresql", [affected("18", "18.7"), affected("17", "17.12")])],
  }),
  cveRecord(POSTGRES_OLD.cve, {
    title: POSTGRES_OLD.title,
    days: 15,
    score: 9.1,
    products: [product("postgresql", "postgresql", [affected("18", "18.4")])],
  }),
  cveRecord(MONGODB.cve, {
    title: MONGODB.title,
    days: 10,
    score: 7.5,
    products: [product("mongodb", "mongodb server", [affected("8.0", "8.0.26")])],
  }),
  cveRecord(REACT.cve, {
    title: REACT.title,
    days: 2,
    products: [product("facebook", "react", [affected("19.0.0", "19.4.0")])],
  }),
  cveRecord(WINDOWS.cve, {
    title: WINDOWS.title,
    days: 12,
    score: 8.8,
    products: [...windowsNames, ...windowsDesktop].map((name) =>
      product("Microsoft", name, [affected("10.0.17763.0", "10.0.17763.9000")]),
    ),
  }),
  ...Array.from({ length: NGINX_COUNT }, (_, i) =>
    cveRecord(`CVE-2099-${2001 + i}`, {
      title: nginxTitle(i + 1),
      days: 25,
      score: 7.4,
      products: [product("f5", "nginx open source", [affected("1.0.0", "1.31.0")])],
    }),
  ),
];

const githubAdvisory = (id: string, title: string, days: number, severity: string, vulnerability: object) => ({
  ghsa_id: id,
  cve_id: null,
  html_url: `https://github.com/advisories/${id}`,
  summary: title,
  description: "### Impact\nA page for **one visitor** can be shown to `another`.\n\n### Patches\nUpgrade.",
  severity,
  references: [],
  published_at: `${daysAgo(days)}T08:00:00Z`,
  updated_at: `${daysAgo(days)}T08:00:00Z`,
  withdrawn_at: null,
  vulnerabilities: [vulnerability],
  cvss_severities: { cvss_v3: { vector_string: null, score: 0 }, cvss_v4: { vector_string: null, score: 0 } },
  cwes: [],
});

export const githubAdvisories = [
  githubAdvisory("GHSA-aaaa-bbbb-0001", FASTAPI.title, 60, "high", {
    package: { ecosystem: "pip", name: "starlette" },
    vulnerable_version_range: "< 1.11.0",
    first_patched_version: "1.11.0",
  }),
  githubAdvisory("GHSA-aaaa-bbbb-0002", NEXTJS.title, 4, "medium", {
    package: { ecosystem: "npm", name: "next" },
    vulnerable_version_range: ">= 16.0.0, < 16.6.0",
    first_patched_version: "16.6.0",
  }),
];

const line = (tool: string, name: string, label: string, released: number, ended: number | null) => ({
  tool_id: tool,
  name,
  label,
  released: daysAgo(released),
  support_ends: ended === null ? null : daysAgo(ended),
  latest: `${name}.1`,
  link: `https://endoflife.date/${tool}`,
});

export const releaseLines = [
  line("linux", "6.12", "Linux 6.12", 700, 8),
  line("postgresql", "19", "PostgreSQL 19", 5, null),
  line("django", "6.2", "Django 6.2", 6, null),
];

export const epss = [
  { cve: NODE.cve, probability: 0.9942, percentile: 0.999 },
  { cve: POSTGRES.cve, probability: 0.004, percentile: 0.31 },
];
export const exploited = [{ cve: NODE.cve, added: daysAgo(1), ransomware: true }];
