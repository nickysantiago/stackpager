import { requestJson } from "../fetch.ts";
import { tools } from "../../shared/tools.ts";

type Product = {
  name: string;
  label: string;
  links: { html: string; releasePolicy: string | null };
  releases: {
    name: string;
    label: string;
    releaseDate: string | null;
    eolFrom?: string | null;
    latest?: { name: string; link: string | null } | null;
  }[];
};

export type ReleaseLine = {
  tool_id: string;
  name: string;
  /** Product and version, such as "PostgreSQL 18". */
  label: string;
  released: string | null;
  support_ends: string | null;
  latest: string | null;
  link: string;
};

export async function fetchReleaseLines(): Promise<ReleaseLine[]> {
  const { result } = await requestJson<{ result: Product[] }>("https://endoflife.date/api/v1/products/full");
  return readReleaseLines(result);
}

export function readReleaseLines(products: Product[]): ReleaseLine[] {
  const byName = new Map(products.map((product) => [product.name, product]));
  return Object.entries(tools).flatMap(([toolId, { endoflife }]) => {
    if (!endoflife) return [];
    const product = byName.get(endoflife);
    // A renamed product would otherwise go quiet without anyone noticing.
    if (!product) throw new Error(`endoflife.date has no product "${endoflife}"`);
    return product.releases.map((release) => ({
      tool_id: toolId,
      name: release.name,
      label: readableLabel(product.label, release.label),
      released: release.releaseDate,
      support_ends: release.eolFrom ?? null,
      latest: release.latest?.name ?? null,
      link: product.links.html,
    }));
  });
}

/** "Apple macOS" and "macOS 26 (Tahoe)" become "macOS 26 (Tahoe)", and "Microsoft Windows" and "11 25H2 (W)" become "Windows 11 25H2 (Home and Pro)". */
export function readableLabel(product: string, release: string) {
  const name = product.replace(/^(Microsoft|Apple) /, "");
  const label = release.toLowerCase().startsWith(name.toLowerCase()) ? release : `${name} ${release}`;
  return label
    .replace("(W)", "(Home and Pro)")
    .replace("(E)", "(Enterprise and Education)")
    .replace(/ \(Upcoming [^)]*\)/, "");
}
