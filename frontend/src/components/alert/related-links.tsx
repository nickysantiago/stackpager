import { ArrowUpRight } from "lucide-react";
import type { AlertLink } from "@/lib/alert-details";
import type { Alert } from "@/lib/alerts";
import { Panel } from "../app/panel";

const groups: { title: string; kinds: AlertLink["kind"][] }[] = [
  { title: "Official", kinds: ["advisory", "announcement", "patch"] },
  { title: "News and analysis", kinds: ["article"] },
];

/** Databases that have a page for every CVE. */
function cveLinks(alert: Alert): AlertLink[] {
  if (alert.kind !== "vulnerability") return [];
  return [
    {
      kind: "advisory",
      title: `${alert.cve} in the CVE database`,
      publisher: "CVE.org",
      url: `https://www.cve.org/CVERecord?id=${alert.cve}`,
    },
    {
      kind: "advisory",
      title: `${alert.cve} in the National Vulnerability Database`,
      publisher: "NVD",
      url: `https://nvd.nist.gov/vuln/detail/${alert.cve}`,
    },
  ];
}

export function RelatedLinks({ alert, links }: { alert: Alert; links: AlertLink[] }) {
  const all = [...links, ...cveLinks(alert)];
  return (
    <Panel className="p-5">
      <h2 className="text-sm font-medium">Related links</h2>
      {groups.map(({ title, kinds }) => {
        const group = all.filter((link) => kinds.includes(link.kind));
        if (group.length === 0) return null;
        return (
          <div key={title} className="mt-4">
            <h3 className="text-[13px] text-ink-3">{title}</h3>
            <ul className="mt-1">
              {group.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group -mx-2 flex items-start gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-raised"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="break-words">{link.title}</span>{" "}
                      <span className="text-ink-3">{link.publisher}</span>
                    </span>
                    <ArrowUpRight
                      className="mt-0.5 size-4 shrink-0 text-ink-3 group-hover:text-ink"
                      aria-label="Opens in a new tab"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Panel>
  );
}
