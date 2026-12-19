import { ChevronLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AlertDetails } from "@/lib/alert-details";
import { formatDate, sampleAlerts, type Alert } from "@/lib/alerts";
import { getTool } from "@/lib/catalog";
import { AlertBadge } from "../alert-row";
import { Panel } from "../app/panel";
import { ToolIcon } from "../tool-icon";
import { AffectedStacks } from "./affected-stacks";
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

function VersionList({ versions }: { versions: string[] }) {
  return (
    <ul className="space-y-1">
      {versions.map((version) => (
        <li key={version}>{version}</li>
      ))}
    </ul>
  );
}

/** `details` can be missing for an alert that has only just come in. */
export function AlertDetail({ alert, details }: { alert: Alert; details?: AlertDetails }) {
  const tool = getTool(alert.toolId);
  const toolName = tool?.name ?? alert.toolId;
  const cve = details?.cve;
  const others = sampleAlerts.filter((other) => other.toolId === alert.toolId && other.id !== alert.id);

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
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">{alert.title}</h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <AlertBadge alert={alert} />
              {cve?.exploited && (
                <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-critical/12 px-2 text-xs font-medium text-critical">
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                  Known to be exploited
                </span>
              )}
              <span className="text-[13px] text-ink-3">
                {toolName}, {formatDate(alert.published)}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6">
          <Panel className="p-5">
            <h2 className="text-sm font-medium">What to do</h2>
            <p className="mt-2 text-lg leading-snug font-medium">{alert.action}</p>
            {(details?.scope || details?.mitigation) && (
              <dl className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
                {details.scope && <Fact label="This only affects you if">{details.scope}</Fact>}
                {details.mitigation && <Fact label="If you can't upgrade yet">{details.mitigation}</Fact>}
              </dl>
            )}
          </Panel>

          <AffectedStacks alert={alert} toolName={toolName} />

          <Panel className="p-5">
            <h2 className="text-sm font-medium">What happened</h2>
            <p className="mt-2 max-w-[70ch] text-[15px] leading-relaxed">{alert.summary}</p>
            {details && (
              <div className="mt-4 border-t border-line pt-4">
                {cve && <h3 className="mb-1.5 text-[13px] text-ink-3">From the CVE record</h3>}
                <p className="max-w-[75ch] text-sm leading-relaxed break-words whitespace-pre-line text-ink-2">
                  {details.description}
                </p>
              </div>
            )}
          </Panel>

          {alert.kind === "vulnerability" && cve && <RiskPanel alert={alert} cve={cve} />}

          {(details || alert.kind === "vulnerability") && <RelatedLinks alert={alert} links={details?.links ?? []} />}
        </div>

        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-1">
          <Panel className="p-5 text-sm">
            <h2 className="font-medium">Details</h2>
            <dl className="mt-4 space-y-4">
              {alert.kind === "vulnerability" && (
                <Fact label="CVE">
                  <span className="font-mono">{alert.cve}</span>
                </Fact>
              )}
              {details?.affected && (
                <Fact label="Affected versions">
                  <VersionList versions={details.affected} />
                </Fact>
              )}
              {details?.fixed && <Fact label="Fixed in">{details.fixed.join(", ")}</Fact>}
              {details?.facts?.map(({ label, value }) => (
                <Fact key={label} label={label}>
                  {value}
                </Fact>
              ))}
              {cve && (
                <>
                  <Fact label="Weakness">
                    <a
                      href={`https://cwe.mitre.org/data/definitions/${cve.weakness.id.replace("CWE-", "")}.html`}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-line-strong underline-offset-4 hover:decoration-ink-3"
                    >
                      {cve.weakness.name}
                    </a>{" "}
                    <span className="whitespace-nowrap text-ink-3">({cve.weakness.id})</span>
                  </Fact>
                  <Fact label="Published by">{cve.assigner}</Fact>
                  <Fact label="Published">{formatDate(alert.published)}</Fact>
                  <Fact label="Record updated">{formatDate(cve.updated)}</Fact>
                </>
              )}
            </dl>
          </Panel>

          {others.length > 0 && (
            <Panel className="p-5">
              <h2 className="text-sm font-medium">More about {toolName}</h2>
              <ul className="mt-4 space-y-4">
                {others.map((other) => (
                  <li key={other.id} className="relative">
                    <p className="mb-1.5 text-sm leading-snug">
                      <Link
                        href={`/alerts/${other.id}`}
                        className="underline-offset-4 after:absolute after:inset-0 hover:underline"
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
