import { isKnown, type AffectedProduct, type VersionRange } from "./advisory.ts";
import { toolVersions, type NumberedVersions } from "./tools.ts";

/**
 * Whether a version is affected. "unknown" is an answer of its own: hiding an
 * alert is only right when the source clearly says the version is fine.
 */
export type Answer = "yes" | "no" | "unknown";
type Product = Omit<AffectedProduct, "toolId">;

export type Version = {
  numbers: number[];
  pre: (string | number)[] | null;
  /** The 2 in OpenSSH 10.6p2. Null when it's not given. */
  patch: number | null;
  wildcard: boolean;
};

// What marks a version as coming before the release: 6.0a1, 1.26.0-0, 16.1.0-canary.3, 4.0.0-M1.
const PRERELEASE =
  /^[.\-_]?(?:(?:alpha|beta|rc|cr|canary|next|preview|pre|dev|snapshot|nightly|milestone|experimental|eap|ea)(?![a-z])|[abm](?=\d)|0(?![\da-z]))/i;

/** Reads the first version in a text, so "PostgreSQL 18.3" and "v18.3" work too. */
export function parseVersion(text: string): Version | null {
  const match = /(\d+(?:\.\d+)*)(\.[*x](?!\w))?(.*)$/is.exec(text);
  if (!match) return null;
  const [, numbers = "", wildcard, rest = ""] = match;
  const pre = PRERELEASE.test(rest)
    ? (rest.toLowerCase().match(/\d+|[a-z]+/g) ?? []).map((part) => (/^\d/.test(part) ? Number(part) : part))
    : null;
  const patch = /^p(\d+)/i.exec(rest)?.[1];
  return {
    numbers: numbers.split(".").map(Number),
    pre,
    patch: patch ? Number(patch) : null,
    wildcard: wildcard !== undefined,
  };
}

export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < Math.max(a.numbers.length, b.numbers.length); i++) {
    const [x, y] = [a.numbers[i] ?? 0, b.numbers[i] ?? 0];
    // Not by subtracting first, because the end of a line is Infinity.
    if (x !== y) return x - y;
  }
  // "through 10.5" includes 10.5p1, so this only counts when both have it.
  if (a.patch !== null && b.patch !== null) return a.patch - b.patch;
  if (!a.pre || !b.pre) return (a.pre ? 0 : 1) - (b.pre ? 0 : 1);
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const [x, y] = [a.pre[i], b.pre[i]];
    if (x === y) continue;
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1;
    if (typeof x === "number" && typeof y === "number") return x - y;
    return String(x) < String(y) ? -1 : 1;
  }
  return 0;
}

const startsWith = (version: Version, prefix: number[]) =>
  prefix.every((number, i) => (version.numbers[i] ?? 0) === number);
const release = (numbers: number[]): Version => ({ numbers, pre: null, patch: null, wildcard: false });
/** The end of a line, such as every 6.12 release. */
const endOf = ({ numbers }: Version) => release([...numbers, Infinity]);
/** Just after a version, before anything that could follow it. */
const justAfter = ({ numbers }: Version) => release([...numbers, 0, 0, 0, 0, 0, 0.5]);

type Bounds = {
  affected: boolean;
  contains: (point: Version) => boolean;
  from: Version | null;
  fix: Version | null;
  edges: Version[];
};

/** Null when a bound isn't a version we can read. */
function readRange(range: VersionRange): Bounds | null {
  const read = (text: string | undefined) => (text === undefined ? undefined : parseVersion(text));
  const [from, after, before, through] = [read(range.from), read(range.after), read(range.before), read(range.through)];
  if ([from, after, before, through].includes(null)) return null;
  // "before 2.568.*" is used for all of 2.568, the same as "through 2.568.*".
  const end = before?.wildcard ? endOf(before) : through?.wildcard ? endOf(through) : through;
  const limit = before?.wildcard ? undefined : before;
  // Microsoft sometimes gives the same build as start and end. The end is the one that's right.
  const empty = from && limit && compareVersions(from, limit) >= 0;
  return {
    affected: range.affected,
    contains: (point) =>
      (!from || (empty ? point.numbers[0] === from.numbers[0] : compareVersions(point, from) >= 0)) &&
      (!after || compareVersions(point, after) > 0) &&
      (!limit || compareVersions(point, limit) < 0) &&
      (!end || compareVersions(point, end) <= 0),
    from: (empty ? null : from) ?? null,
    fix: (range.affected && limit) || null,
    edges: [from, after, before, through].filter((edge) => edge !== undefined && edge !== null),
  };
}

/** Whether a version is in the line that a fix was made for: 18.3 and 18.4, or 6.12.90 and 6.12.95. */
function inLineOf(fix: Version, version: Version, { depth = 3, line }: NumberedVersions) {
  const length = line ?? Math.max(fix.numbers.length, depth) - 1;
  return startsWith(
    version,
    Array.from({ length }, (_, i) => fix.numbers[i] ?? 0),
  );
}

/**
 * Records often list overlapping ranges, such as "before 1.31.2" and "1.30.0 to
 * 1.30.3" for a fix that also went into an older line. Then 1.30.4 has the fix,
 * although the first range includes it.
 */
function hasBackport(point: Version, range: Bounds, ranges: Bounds[], scheme: NumberedVersions) {
  return ranges.some(
    ({ fix }) =>
      fix &&
      fix !== range.fix &&
      compareVersions(fix, point) <= 0 &&
      inLineOf(fix, point, scheme) &&
      (!range.from || compareVersions(range.from, fix) < 0),
  );
}

function checkProduct(product: Product, version: Version, scheme: NumberedVersions): Answer {
  if (!isKnown(product)) return "unknown";
  const ranges = product.versions.map(readRange);
  if (ranges.includes(null)) return "unknown";
  const readable = ranges as Bounds[];

  const isAffected = (point: Version) => {
    if (readable.some((range) => !range.affected && range.contains(point))) return false;
    if (
      readable.some((range) => range.affected && range.contains(point) && !hasBackport(point, range, readable, scheme))
    )
      return true;
    return product.othersAffected === true;
  };
  // "18" stands for any 18.x, so check everywhere the answer could change along that line.
  const points = [version];
  if (!version.pre && version.numbers.length < (scheme.depth ?? 3)) {
    const edges = readable.flatMap((range) => range.edges).filter((edge) => startsWith(edge, version.numbers));
    points.push(...edges, ...edges.map(justAfter), endOf(version));
  }
  // "10.6" could be 10.6p1 or 10.6p2.
  if (version.patch === null) {
    for (const edge of readable.flatMap((range) => range.edges)) {
      if (edge.patch !== null && compareVersions(edge, version) === 0)
        points.push(edge, { ...edge, patch: Math.max(1, edge.patch - 1) }, { ...edge, patch: edge.patch + 1 });
    }
  }
  const answers = new Set(points.map(isAffected));
  return answers.size > 1 ? "unknown" : answers.has(true) ? "yes" : "no";
}

/** Any "yes" counts. A "no" only does when nothing is left in doubt. */
function combine(answers: Answer[]): Answer {
  if (answers.includes("yes")) return "yes";
  return answers.length === 0 || answers.includes("unknown") ? "unknown" : "no";
}

const matchesName = (name: string, patterns: string[]) =>
  patterns.some((pattern) =>
    pattern.endsWith("*") ? name.toLowerCase().startsWith(pattern.slice(0, -1)) : name.toLowerCase() === pattern,
  );

/** Products that have the same version numbers as the tool itself. Spring Framework's differ from Spring Boot's. */
function withToolVersion(products: Product[], { names }: NumberedVersions) {
  return names ? products.filter(({ name }) => matchesName(name, names)) : products;
}

const BUILD = /\b(?:\d+\.\d+\.)?(\d{4,5}\.\d+)\b/;

/** "Windows 11 Version 24H2" and "11 24H2" both become ["11", "24h2"]. */
function nameParts(toolId: string, text: string): string[] {
  const parts =
    text
      .toLowerCase()
      .replace(/\(.*?\)|service pack \d+|\bsp\d+|\d+-bit|\bx\d+\S*|\barm64\S*/g, " ")
      .replace(BUILD, " ")
      .match(toolId === "windows" ? /\bserver\b|\br2\b|\d[\dh]*/g : /\br2\b|\d+/g) ?? [];
  return toolId === "windows" && /^20\d\d$/.test(parts[0] ?? "") ? ["server", ...parts] : parts;
}

/** For tools whose versions are separate products, such as Windows 11 24H2. */
function productsNamed(toolId: string, version: string, products: Product[]) {
  const wanted = nameParts(toolId, version);
  return products.filter(({ name }) => {
    const parts = nameParts(toolId, name);
    // Without a number in its name, a product could belong to any version.
    return parts.length === 0 || wanted.every((part, i) => parts[i] === undefined || parts[i] === part);
  });
}

function checkNamed(toolId: string, version: string, products: Product[]): Answer {
  const named = productsNamed(toolId, version, products);
  if (named.length === 0) return "no";
  const build = BUILD.exec(version)?.[0];
  return combine(
    named.map((product) => {
      const { package: part, versions } = product;
      if (nameParts(toolId, product.name).length === 0) return "unknown";
      if (versions.length === 0) return product.othersAffected && !part ? "yes" : "unknown";
      if (!build || part) return "unknown";
      // "26100.4652" is what Windows shows for 10.0.26100.4652.
      const start = versions
        .flatMap(({ before, from }) => before ?? from ?? [])[0]
        ?.split(".")
        .slice(0, 2)
        .join(".");
      return checkProduct(product, parseVersion(build.split(".").length === 2 ? `${start}.${build}` : build)!, {});
    }),
  );
}

export function checkVersion(toolId: string, version: string, products: Product[]): Answer {
  const scheme = toolVersions[toolId];
  if (!scheme || !version.trim()) return "unknown";
  if (scheme === "named") return checkNamed(toolId, version, products);
  const parsed = parseVersion(version);
  if (!parsed) return "unknown";
  return combine(withToolVersion(products, scheme).map((product) => checkProduct(product, parsed, scheme)));
}

const list = (items: string[], word: "and" | "or") =>
  new Intl.ListFormat("en", { type: word === "and" ? "conjunction" : "disjunction" }).format(items);
/** What people call a product: spring-web for "org.springframework:spring-web", containerd for "github.com/containerd/containerd/v2". */
function shortName(name: string) {
  const [last = name, before] = name.replace(/^\S+:/, "").split("/").reverse();
  // GitHub Actions are owner/name, which is how people write them.
  if (!/^[\w-]+(\.[\w-]+)+\//.test(name)) return name.replace(/^\S+:/, "");
  return /^v\d+$/.test(last) ? (before ?? last) : last;
}

/** Newest first, and without test versions if there are others. */
function sortFixes(products: Product[]) {
  const fixes = [...new Set(products.flatMap(({ fixed }) => fixed))]
    .flatMap((text) => {
      const version = parseVersion(text);
      return version ? [{ text, version }] : [];
    })
    .sort((a, b) => compareVersions(b.version, a.version));
  const releases = fixes.filter(({ version }) => !version.pre);
  return releases.length > 0 ? releases : fixes;
}

/** The smallest step up that has the fix: the same line if it got one, else the next line that did. */
function nextFix(version: Version, fixes: ReturnType<typeof sortFixes>, scheme: NumberedVersions) {
  const isNewer = (fix: Version) => {
    const order = compareVersions(fix, version);
    return order > 0 || (order === 0 && fix.patch !== null && version.patch === null);
  };
  const newer = fixes.filter((fix) => isNewer(fix.version)).reverse();
  return newer.find((fix) => inLineOf(fix.version, version, scheme)) ?? newer[0];
}

function describeUpgrade(products: Product[], version: Version | null, scheme: NumberedVersions) {
  const fixes = sortFixes(products);
  const next = version && nextFix(version, fixes, scheme);
  if (next) return next.text;
  // Every listed fix is older than what's running, so none of them is an upgrade.
  if (version && fixes.length > 0) return null;
  if (fixes.length > 4) return `${fixes[0]!.text}, or the newest release of an older line`;
  if (fixes.length > 0)
    return list(
      fixes.map(({ text }) => text),
      "or",
    );
  // Some vendors only say what the last affected version is.
  const last = products
    .flatMap(({ versions }) => versions.flatMap((range) => (range.affected && range.through ? [range.through] : [])))
    .flatMap((text) => parseVersion(text) ?? [])
    .sort(compareVersions)
    .at(-1);
  return last ? `a version after ${last.numbers.join(".")}` : null;
}

const NO_FIX = "No fixed version is listed yet, so check the advisory";

/** What to do about a vulnerability, in a few words. With a version, it's about that one. */
export function describeFix(toolId: string, version: string, products: Product[]): string {
  const scheme = toolVersions[toolId];
  if (scheme === "named") {
    const relevant = version ? productsNamed(toolId, version, products) : products;
    const packages = [
      ...new Set(relevant.filter(({ fixed }) => fixed.length > 0).flatMap((product) => product.package ?? [])),
    ];
    if (packages.length > 0)
      return packages.length > 4
        ? `Update ${packages.slice(0, 3).join(", ")} and ${packages.length - 3} more packages`
        : `Update ${list(packages, "and")}`;
    if (relevant.length > 0 && relevant.every((product) => product.package && product.fixed.length === 0))
      return NO_FIX;
    return "Install the latest security updates";
  }

  const own = scheme ? withToolVersion(products, scheme) : [];
  if (own.length > 0) {
    const upgrade = describeUpgrade(own, version ? parseVersion(version) : null, scheme!);
    return upgrade ? `Upgrade to ${upgrade}` : NO_FIX;
  }
  const names = [...new Set(products.map(({ name }) => shortName(name)))];
  if (names.length === 0) return NO_FIX;
  // Red Hat sells each line as its own product, and its fixes are package revisions such as 26.6-24.
  const lines = new Map(
    names.map((name) => [name.replace(/ \d[\d.]*$/, "").toLowerCase(), name.replace(/ \d[\d.]*$/, "")]),
  );
  if (lines.size === 1 && names.some((name) => / \d[\d.]*$/.test(name))) {
    return products.some(({ fixed }) => fixed.length > 0)
      ? `Install the latest update of ${[...lines.values()][0]}`
      : NO_FIX;
  }
  if (names.length > 1) {
    return `Upgrade ${names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : list(names, "and")}`;
  }
  const [name] = names;
  const upgrade = describeUpgrade(products, null, {});
  // Nearly every one of these is about an action that somebody else made.
  if (toolId === "github-actions") {
    return `If you use ${name}, ${upgrade ? `upgrade it to ${upgrade}` : "check the advisory, because no fixed version is listed yet"}`;
  }
  return upgrade ? `Upgrade ${name} to ${upgrade}` : NO_FIX;
}

/** What to do about any kind of alert, in a few words. */
export function describeAction(kind: string, toolId: string, version: string, products: Product[]) {
  if (kind === "end-of-life") return "Move to a supported version";
  if (kind === "release") return "Read the release notes before upgrading";
  return describeFix(toolId, version, products);
}
