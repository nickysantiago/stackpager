import { CalendarX2, Package, ShieldAlert, Siren, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate, newsLabels, type Alert, type NewsKind } from "@/lib/alerts";
import { resolveTools } from "@/lib/catalog";
import { summarize } from "@/lib/text";
import { SeverityBadge } from "./status";
import { ToolIcon } from "./tool-icon";

const newsIcons: Record<NewsKind, LucideIcon> = {
  "end-of-life": CalendarX2,
  release: Package,
  incident: Siren,
};

export function ExploitedBadge() {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-critical/12 px-2 text-xs font-medium text-critical">
      <ShieldAlert className="size-3.5" aria-hidden="true" />
      Known to be exploited
    </span>
  );
}

export function AlertBadge({ alert }: { alert: Pick<Alert, "kind" | "severity" | "cvss"> }) {
  if (alert.kind === "vulnerability") return <SeverityBadge severity={alert.severity} cvss={alert.cvss} />;
  const Icon = newsIcons[alert.kind];
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md bg-line px-2 text-xs font-medium text-ink-2">
      <Icon className="size-3.5" aria-hidden="true" />
      {newsLabels[alert.kind]}
    </span>
  );
}

type Props = {
  alert: Alert;
  /** Off for the examples on the landing page, which have no page of their own. */
  linked?: boolean;
  handled?: boolean;
  /** Extra line under the text, such as the stacks affected. */
  footer?: ReactNode;
  action?: ReactNode;
};

export function AlertRow({ alert, linked = true, handled = false, footer, action }: Props) {
  const tools = resolveTools(alert.toolIds);
  const [tool] = tools;
  const summary = summarize(alert, 220);
  return (
    <li
      className={`relative flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-start sm:gap-4 ${linked ? "hover:bg-raised/50" : ""}`}
    >
      <div className={`flex min-w-0 flex-1 gap-4 ${handled ? "opacity-55" : ""}`}>
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-raised">
          {tool && <ToolIcon tool={tool} colored />}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h3 className="text-sm font-medium">
              {linked ? (
                // Stretched over the whole row. Other links and buttons in it sit above with z-10.
                <Link
                  href={`/alerts/${alert.id}`}
                  prefetch={false}
                  className="break-words after:absolute after:inset-0"
                >
                  {alert.title}
                </Link>
              ) : (
                alert.title
              )}
            </h3>
            <AlertBadge alert={alert} />
            {alert.exploited && <ExploitedBadge />}
          </div>
          {summary && <p className="mt-1 max-w-[70ch] text-sm text-pretty break-words text-ink-2">{summary}</p>}
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-3">
            <span>{tools.map(({ name }) => name).join(", ")}</span>
            <span>{formatDate(alert.published)}</span>
            {alert.cve && (
              <a
                href={`https://www.cve.org/CVERecord?id=${alert.cve}`}
                target="_blank"
                rel="noreferrer"
                className="relative z-10 font-mono text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink-3"
              >
                {alert.cve}
              </a>
            )}
            <span className="text-ink-2">{alert.action}</span>
          </p>
          {footer}
        </div>
      </div>
      {action && <div className="relative z-10 pl-13 sm:pl-0">{action}</div>}
    </li>
  );
}
