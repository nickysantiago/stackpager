import { severities, severityLabels, type Alert } from "@/lib/alerts";
import { getTool } from "@/lib/catalog";
import { matchAlerts, type AlertRules } from "@/lib/stacks";
import { AlertBadge } from "../alert-row";
import { LogoMark } from "../logo";

function mostSerious(alerts: Alert[]): Alert | undefined {
  for (const severity of severities) {
    const match = alerts.find((alert) => alert.kind === "vulnerability" && alert.severity === severity);
    if (match) return match;
  }
  return alerts[0];
}

type Props = { stackName: string; toolIds: string[]; rules: AlertRules };

/** Shows the email these settings would produce, using a sample alert for the picked tools. */
export function EmailPreview({ stackName, toolIds, rules }: Props) {
  const alerts = matchAlerts(toolIds, rules);
  const alert = mostSerious(alerts);
  const tool = alert && getTool(alert.toolId);
  const daily = rules.timing === "daily";

  const subject = !alert
    ? ""
    : daily
      ? `${stackName}: ${alerts.length} new ${alerts.length === 1 ? "alert" : "alerts"} today`
      : `${alert.kind === "vulnerability" ? `${severityLabels[alert.severity]}: ` : ""}${alert.title}`;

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
                <dd className="min-w-0 font-medium">{subject}</dd>
              </div>
            </dl>
            <div className="px-5 py-5">
              <LogoMark className="size-7" />
              <p className="mt-5 text-base leading-snug font-semibold">{alert.title}</p>
              <div className="mt-3">
                <AlertBadge alert={alert} />
              </div>
              <p className="mt-4 leading-relaxed text-ink-2">{alert.summary}</p>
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
              {daily && alerts.length > 1 && (
                <p className="mt-4 border-t border-line pt-4 text-[13px] text-ink-3">
                  Followed by {alerts.length - 1} more {alerts.length === 2 ? "alert" : "alerts"}.
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="px-5 py-10 text-center text-ink-3">
            No sample alert matches these tools and settings, so there&apos;s nothing to preview.
          </p>
        )}
      </div>
    </section>
  );
}
