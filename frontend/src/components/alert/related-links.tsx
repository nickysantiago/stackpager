import { ArrowUpRight } from "lucide-react";
import type { NamedLink } from "@/lib/links";
import { Panel } from "../app/panel";

const groups: { title: string; kinds: NamedLink["kind"][] }[] = [
  { title: "Advisories", kinds: ["advisory"] },
  { title: "Fixes", kinds: ["patch"] },
  { title: "News and analysis", kinds: ["article"] },
  { title: "More", kinds: ["other"] },
];

/** Some records link to every commit and every update, which can be dozens. */
const SHOWN = 5;

function LinkList({ links }: { links: NamedLink[] }) {
  return (
    <ul>
      {links.map((link) => (
        <li key={link.url}>
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="group -mx-2 flex items-start gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-raised"
          >
            <span className="min-w-0 flex-1 break-words">
              {link.title} <span className="text-ink-3">{link.publisher}</span>
            </span>
            <ArrowUpRight
              className="mt-0.5 size-4 shrink-0 text-ink-3 group-hover:text-ink"
              aria-label="Opens in a new tab"
            />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function RelatedLinks({ links }: { links: NamedLink[] }) {
  if (links.length === 0) return null;
  return (
    <Panel className="p-5">
      <h2 className="text-sm font-medium">Related links</h2>
      {groups.map(({ title, kinds }) => {
        const group = links.filter((link) => kinds.includes(link.kind));
        if (group.length === 0) return null;
        const rest = group.slice(SHOWN);
        return (
          <div key={title} className="mt-4">
            <h3 className="mb-1 text-[13px] text-ink-3">{title}</h3>
            <LinkList links={group.slice(0, SHOWN)} />
            {rest.length > 0 && (
              <details>
                <summary className="cursor-pointer py-2 text-[13px] text-ink-2 hover:text-ink">
                  Show {rest.length} more
                </summary>
                <LinkList links={rest} />
              </details>
            )}
          </div>
        );
      })}
    </Panel>
  );
}
