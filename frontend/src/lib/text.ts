import type { Alert } from "./alerts";

/** Advisories from GitHub are written in Markdown. This leaves readable text, and never HTML. */
export function plainText(markdown: string) {
  return markdown
    .replace(/\r/g, "")
    .replace(/^```.*$/gm, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The first sentences that fit, on one line. */
export function shorten(text: string, length: number) {
  const line = plainText(text).replace(/\s+/g, " ");
  if (line.length <= length) return line;
  const cut = line.slice(0, length);
  const sentence = cut.lastIndexOf(". ");
  return sentence > length / 3 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

export function listNames(names: string[], word: "and" | "or" = "and") {
  return new Intl.ListFormat("en", { type: word === "and" ? "conjunction" : "disjunction" }).format(names);
}

/** The start of an alert's description, without what its title already says. */
export function summarize({ title, summary }: Pick<Alert, "title" | "summary">, length: number) {
  const withoutHeadings = summary.replace(/^#{1,6}\s.*$/gm, "");
  const text = plainText(withoutHeadings).replace(
    /^In the Linux kernel, the following vulnerability has been resolved:\s*/,
    "",
  );
  return shorten(text.startsWith(title) ? text.slice(title.length).replace(/^[.\s]+/, "") : text, length);
}
