import type { AlertLink } from "./alerts";

export type NamedLink = AlertLink & { title: string; publisher: string };

/** How to name links from sites that come up a lot. The first group in the pattern fills in {}. */
const known: { pattern: RegExp; title: string; publisher: string; kind?: AlertLink["kind"] }[] = [
  { pattern: /^github\.com\/advisories\/(GHSA[\w-]+)/, title: "Advisory {}", publisher: "GitHub", kind: "advisory" },
  {
    pattern: /^github\.com\/[^/]+\/[^/]+\/security\/advisories\/(GHSA[\w-]+)/,
    title: "Advisory {} from the project",
    publisher: "GitHub",
    kind: "advisory",
  },
  { pattern: /^github\.com\/[^/]+\/[^/]+\/commit\/(\w{7})/, title: "Commit {}", publisher: "GitHub", kind: "patch" },
  { pattern: /^github\.com\/[^/]+\/[^/]+\/pull\/(\d+)/, title: "Pull request #{}", publisher: "GitHub", kind: "patch" },
  { pattern: /^github\.com\/[^/]+\/[^/]+\/releases\/tag\/([^/?#]+)/, title: "Release {}", publisher: "GitHub" },
  { pattern: /^git\.kernel\.org\/stable\/c\/(\w{12})/, title: "Commit {}", publisher: "Linux kernel", kind: "patch" },
  {
    pattern: /^msrc\.microsoft\.com\/update-guide\/vulnerability\/(CVE[\w-]+)/i,
    title: "Update guide for {}",
    publisher: "Microsoft",
    kind: "advisory",
  },
  {
    pattern: /^support\.apple\.com\/(?:[\w-]+\/)?(\d+)/,
    title: "Security update {}",
    publisher: "Apple",
    kind: "advisory",
  },
  { pattern: /^access\.redhat\.com\/errata\/(RH[\w:-]+)/, title: "Update {}", publisher: "Red Hat", kind: "advisory" },
  {
    pattern: /^access\.redhat\.com\/security\/cve\/(CVE[\w-]+)/i,
    title: "{} at Red Hat",
    publisher: "Red Hat",
    kind: "advisory",
  },
  { pattern: /^bugzilla\.redhat\.com\/show_bug\.cgi\?id=(\d+)/, title: "Bug {}", publisher: "Red Hat" },
  {
    pattern: /^www\.postgresql\.org\/support\/security\/(CVE[\w-]+)/i,
    title: "{} at PostgreSQL",
    publisher: "PostgreSQL",
    kind: "advisory",
  },
  { pattern: /^endoflife\.date\//, title: "Versions and support dates", publisher: "endoflife.date" },
];

function nameLink(link: AlertLink): NamedLink {
  const url = new URL(link.url);
  const host = url.hostname.replace(/^www\./, "");
  const address = url.hostname + url.pathname + url.search;
  for (const { pattern, title, publisher, kind } of known) {
    const match = pattern.exec(address);
    if (match) return { url: link.url, kind: kind ?? link.kind, title: title.replace("{}", match[1] ?? ""), publisher };
  }
  const path = (url.pathname + url.search + url.hash).replace(/^\/|\/$/g, "");
  return { ...link, title: path.length > 70 ? `${path.slice(0, 69)}…` : path || host, publisher: host };
}

/** Links from the source, plus the two databases that have a page for every CVE. */
export function nameLinks(links: AlertLink[], cve: string | null): NamedLink[] {
  const named = links
    .filter(({ url }) => !cve || !/^https?:\/\/(nvd\.nist\.gov|(www\.)?cve\.org)\//.test(url))
    .map(nameLink);
  if (!cve) return named;
  return [
    ...named,
    {
      kind: "advisory",
      title: `${cve} in the CVE database`,
      publisher: "CVE.org",
      url: `https://www.cve.org/CVERecord?id=${cve}`,
    },
    {
      kind: "advisory",
      title: `${cve} in the National Vulnerability Database`,
      publisher: "NVD",
      url: `https://nvd.nist.gov/vuln/detail/${cve}`,
    },
  ];
}

/** CVE records name their publisher by an account name. */
const publishers: Record<string, string> = {
  microsoft: "Microsoft",
  apple: "Apple",
  redhat: "Red Hat",
  GitHub_M: "GitHub",
  oracle: "Oracle",
  vmware: "VMware",
  apache: "Apache Software Foundation",
  elastic: "Elastic",
  mongodb: "MongoDB",
  mozilla: "Mozilla",
  hackerone: "HackerOne",
  mitre: "MITRE",
  jenkins: "Jenkins",
  DSF: "Django Software Foundation",
  openjs: "OpenJS Foundation",
  f5: "F5",
  canonical: "Canonical",
  zdi: "Zero Day Initiative",
  kubernetes: "Kubernetes",
};

export const publisherName = (name: string) => publishers[name] ?? name;
