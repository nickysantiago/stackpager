import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate, type AlertDetail } from "@/lib/alerts";
import { getTool, resolveTools } from "@/lib/catalog";
import { nameLinks, publisherName } from "@/lib/links";
import type { RelatedAlert } from "@/lib/server-api";
import { listNames, plainText } from "@/lib/text";
import { AlertBadge, ExploitedBadge } from "../alert-row";
import { Panel } from "../app/panel";
import { ToolIcon } from "../tool-icon";
import { AffectedStacks } from "./affected-stacks";
import { AffectedVersions } from "./affected-versions";
import { Comments } from "./comments";
import { RelatedLinks } from "./related-links";
import { RiskPanel } from "./risk-panel";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] text-ink-3">{label}</dt>
      <dd className="mt-1 break-words">{children}</dd>
    </div>
  );
}

export function AlertPage({ alert, related }: { alert: AlertDetail; related: RelatedAlert[] }) {
  const tools = resolveTools(alert.tools.map(({ id }) => id));
  const [tool] = tools;
  const toolNames = listNames(tools.map(({ name }) => name));
  const isVulnerability = alert.kind === "vulnerability";

  return (
    <div className="space-y-6">
      <header>
        <Link href="/alerts" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden="true" />
          Alerts
        </Link>
        <div className="mt-4 flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-raised">
            {tool && <ToolIcon tool={tool} colored className="size-6" />}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance break-words">
              {alert.title}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <AlertBadge alert={alert} />
              {alert.exploited && <ExploitedBadge />}
              <span className="text-[13px] text-ink-3">
                {toolNames}, {formatDate(alert.published)}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6">
          <Panel className="p-5">
            <h2 className="text-sm font-medium">What to do</h2>
            {alert.tools.length === 1 ? (
              <p className="mt-2 text-lg leading-snug font-medium break-words">{alert.tools[0].action}</p>
            ) : (
              <dl className="mt-3 space-y-3">
                {alert.tools.map(({ id, action }) => (
                  <div key={id}>
                    <dt className="text-[13px] text-ink-3">{getTool(id)?.name}</dt>
                    <dd className="mt-0.5 font-medium break-words">{action}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>

          <AffectedStacks alertId={alert.id} tools={tools} />

          <Panel className="p-5">
            <h2 className="text-sm font-medium">What happened</h2>
            <p className="mt-3 max-w-[75ch] text-sm leading-relaxed break-words whitespace-pre-line text-ink-2">
              {plainText(alert.description) || "The source doesn't give a description."}
            </p>
          </Panel>

          {isVulnerability && <RiskPanel alert={alert} />}

          <RelatedLinks links={nameLinks(alert.links, alert.cve)} />
        </div>

        <div className="grid min-w-0 gap-6 sm:grid-cols-2 xl:grid-cols-1">
          <Panel className="min-w-0 p-5 text-sm">
            <h2 className="font-medium">Details</h2>
            <dl className="mt-4 space-y-4">
              {alert.cve && (
                <Fact label="CVE">
                  <span className="font-mono">{alert.cve}</span>
                </Fact>
              )}
              {isVulnerability && <AffectedVersions tools={alert.tools} />}
              {alert.weakness && (
                <Fact label="Weakness">
                  <a
                    href={`https://cwe.mitre.org/data/definitions/${alert.weakness.id.replace("CWE-", "")}.html`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-line-strong underline-offset-4 hover:decoration-ink-3"
                  >
                    {alert.weakness.name || alert.weakness.id}
                  </a>{" "}
                  {alert.weakness.name && <span className="whitespace-nowrap text-ink-3">({alert.weakness.id})</span>}
                </Fact>
              )}
              {alert.publisher && (
                <Fact label={isVulnerability ? "Published by" : "Source"}>{publisherName(alert.publisher)}</Fact>
              )}
              <Fact label="Published">{formatDate(alert.published)}</Fact>
              {isVulnerability && <Fact label="Record updated">{formatDate(alert.updated)}</Fact>}
            </dl>
          </Panel>

          {tool && related.length > 0 && (
            <Panel className="min-w-0 p-5">
              <h2 className="text-sm font-medium">More about {tool.name}</h2>
              <ul className="mt-4 space-y-4">
                {related.map((other) => (
                  <li key={other.id} className="relative">
                    <p className="mb-1.5 text-sm leading-snug">
                      <Link
                        href={`/alerts/${other.id}`}
                        prefetch={false}
                        className="line-clamp-3 break-words underline-offset-4 after:absolute after:inset-0 hover:underline"
                      >
                        {other.title}
                      </Link>
                    </p>
                    <AlertBadge alert={other} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>

      {/* Outside the grid, so it stays last on phones too. */}
      <Comments alertId={alert.id} />
    </div>
  );
}
