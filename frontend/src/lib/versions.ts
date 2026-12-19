import type { AffectedProduct, VersionRange } from "./alerts";
import type { Tool } from "./catalog";

export const VERSION_MAX_LENGTH = 60;
/** The id of a tool's version box in the stack form. */
export const versionFieldId = (toolId: string) => `version-${toolId}`;

/** Why a version can't be used, or null if it can. Leaving it empty is fine. */
export function versionProblem({ version: example }: Tool, value: string) {
  return value.trim() && !/\d/.test(value) ? `Enter a number, such as ${example}.` : null;
}

const countNumbers = (text: string) => /\d+(\.\d+)*/.exec(text)?.[0].split(".").length ?? 0;

/** How to get more exact matches out of a version that works but leaves something open. */
export function versionHint({ id, version: example = "" }: Tool, value: string) {
  if (!value.trim()) return null;
  if (id === "windows" || id === "sql-server") {
    const build = id === "windows" ? "26200.10248" : "16.0.4335.5";
    return /\d{4,5}\.\d+/.test(value)
      ? null
      : `Add the build, such as ${value.trim()} ${build}, to hide what your updates already fixed.`;
  }
  return countNumbers(value) < countNumbers(example)
    ? `Enter the full version, such as ${example}, for exact matches.`
    : null;
}

function describeRange({ from, after, before, through }: VersionRange) {
  if (from && from === through) return from;
  const start = from ?? (after && `after ${after}`);
  if (start && before) return `${start} and later, before ${before}`;
  if (start && through) return `${start} through ${through}`;
  if (start) return `${start} and later`;
  if (before) return `Before ${before}`;
  return through ? `Up to ${through}` : "Every version";
}

/** The affected versions in words. Empty when the source doesn't say. */
export function describeAffected({ versions, othersAffected, fixed }: AffectedProduct): string[] {
  const ranges = versions.filter(({ affected }) => affected);
  if (!othersAffected) return ranges.map(describeRange);
  // Everything is affected except the ranges listed as safe. The kernel's records work
  // this way, and list the version that introduced the problem as an affected one.
  const until = fixed.length > 0 ? ", until the fix" : "";
  const starts = ranges.flatMap(({ from }) => from ?? []);
  return starts.length > 0 ? starts.map((from) => `${from} and later${until}`) : [`Every version${until}`];
}
