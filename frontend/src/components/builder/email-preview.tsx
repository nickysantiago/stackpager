"use client";

import type { ReactNode } from "react";
import { severities, severityLabels, type Alert } from "@/lib/alerts";
import { getTool } from "@/lib/catalog";
import { useAlerts } from "@/lib/matches";
import { completeStack, type AlertRules } from "@/lib/stacks";
import { summarize } from "@/lib/text";
import { AlertBadge } from "../alert-row";
import { LoadError } from "../app/load-error";
import { LogoMark } from "../logo";

function mostSerious(alerts: Alert[]): Alert | undefined {
  for (const severity of severities) {
    const match = alerts.find((alert) => alert.severity === severity);
    if (match) return match;
  }
  return alerts[0];
}

type PreviewProps = { stackName: string; toolIds: string[]; versions: Record<string, string>; rules: AlertRules };

/** Shows the last email that these settings would have sent. */
export function EmailPreview({ stackName, toolIds, versions, rules }: PreviewProps) {
  const stack = completeStack({ id: "preview", name: stackName, toolIds, versions, rules, paused: false, handled: [] });
  const { data, failed, retry } = useAlerts([stack], "open", 200);
  // Everything that came out on the last day with alerts.
  const latest = data?.alerts.filter(({ published }) => published === data.alerts[0].published) ?? [];
  return (
    <EmailCard stackName={stackName} rules={rules} alert={mostSerious(latest)} count={latest.length}>
      {failed && !data ? (
        <LoadError onRetry={retry} />
      ) : (
        <p className="px-5 py-10 text-center text-ink-3">
          {data
            ? "Nothing from the last month matches these tools and settings, so there's nothing to preview."
            : "Looking for a recent alert…"}
        </p>
      )}
    </EmailCard>
  );
}

type CardProps = {
  stackName: string;
  rules: AlertRules;
  alert: Alert | undefined;
  /** How many alerts there are that day. */
  count: number;
  /** Shown when there's no alert. */
  children?: ReactNode;
};

export function EmailCard({ stackName, rules, alert, count, children }: CardProps) {
  const tool = alert && getTool(alert.toolIds[0]);
  const daily = rules.timing === "daily";
  const subject = !alert
    ? ""
    : daily
      ? `${stackName}: ${count} new ${count === 1 ? "alert" : "alerts"} today`
      : `${alert.severity ? `${severityLabels[alert.severity]}: ` : ""}${alert.title}`;

  return (
    <section aria-label="Email preview">
      <h2 className="mb-3 text-sm font-medium">Email preview</h2>
      <div className="overflow-hidden rounded-xl border border-line bg-surface text-sm">
        {alert ? (
          <>
            <dl className="space-y-1 border-b border-line px-5 py-4 text-[13px]">
              <div className="flex gap-2">
                <dt className="w-14 shrink-0 text-ink-3">To</dt>
                <dd className="min-w-0 truncate text-ink-2">{rules.emails.join(", ") || "No one yet"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-14 shrink-0 text-ink-3">Subject</dt>
                <dd className="min-w-0 font-medium break-words">{subject}</dd>
              </div>
            </dl>
            <div className="px-5 py-5">
              <LogoMark className="size-7" />
              <p className="mt-5 text-base leading-snug font-semibold break-words">{alert.title}</p>
              <div className="mt-3">
                <AlertBadge alert={alert} />
              </div>
              <p className="mt-4 leading-relaxed break-words text-ink-2">{summarize(alert, 280)}</p>
              <dl className="mt-4 space-y-2 border-t border-line pt-4 text-[13px]">
                <div className="flex gap-3">
                  <dt className="w-14 shrink-0 text-ink-3">Tool</dt>
                  <dd>{tool?.name}</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-14 shrink-0 text-ink-3">Stack</dt>
                  <dd className="min-w-0 break-words">{stackName}</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-14 shrink-0 text-ink-3">To do</dt>
                  <dd>{alert.action}</dd>
                </div>
              </dl>
              {daily && count > 1 && (
                <p className="mt-4 border-t border-line pt-4 text-[13px] text-ink-3">
                  Followed by {count - 1} more {count === 2 ? "alert" : "alerts"}.
                </p>
              )}
            </div>
          </>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
