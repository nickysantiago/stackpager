import { ShieldAlert } from "lucide-react";
import { formatDate, severityLabels, type AlertDetail } from "@/lib/alerts";
import { readCvssVector } from "@/lib/cvss";
import { Panel } from "../app/panel";
import { statusStyles } from "../status";

/** Never rounds up to 100%, because the score is only ever an estimate. */
function formatProbability(probability: number) {
  const percent = probability * 100;
  if (percent >= 99) return "Over 99%";
  if (percent < 1) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}

/** A 0 to 100% bar. The number is always written next to it. */
function Meter({ value, className }: { value: number; className: string }) {
  return (
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <div className={`h-full rounded-full ${className}`} style={{ width: `${Math.max(value * 100, 1)}%` }} />
    </div>
  );
}

function Missing({ children }: { children: string }) {
  return <p className="mt-2 text-sm leading-relaxed text-ink-2">{children}</p>;
}

export function RiskPanel({ alert }: { alert: AlertDetail }) {
  const { epss, exploited, severity, cvss, cvssVector } = alert;
  const { version, metrics } = readCvssVector(cvssVector ?? "");

  return (
    <Panel className="p-5">
      <h2 className="text-sm font-medium">Risk</h2>

      {exploited && (
        <div className="mt-4 flex gap-3 rounded-lg bg-critical/10 px-4 py-3 text-sm">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-critical" aria-hidden="true" />
          <p>
            <span className="font-medium">Attackers are known to have used this.</span>{" "}
            <span className="text-ink-2">
              CISA added it to its list of exploited vulnerabilities on {formatDate(exploited.since)}
              {exploited.ransomware && ", and has linked it to ransomware"}.
            </span>
          </p>
        </div>
      )}

      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="text-[13px] text-ink-3">Exploit probability</h3>
          {epss ? (
            <>
              <p className="mt-1 text-3xl font-semibold tracking-tight">{formatProbability(epss.probability)}</p>
              <Meter value={epss.probability} className="bg-ink" />
              <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
                Estimated chance of an attack in the next 30 days. Higher than {Math.floor(epss.percentile * 100)}% of
                all scored vulnerabilities.
              </p>
              <p className="mt-1.5 text-[13px] text-ink-3">
                <a
                  href="https://www.first.org/epss/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-line-strong underline-offset-4 hover:text-ink"
                >
                  EPSS
                </a>{" "}
                score from {formatDate(epss.date)}
              </p>
            </>
          ) : (
            <Missing>Not estimated yet. New vulnerabilities usually get a score within a few days.</Missing>
          )}
        </div>
        <div>
          <h3 className="text-[13px] text-ink-3">Severity</h3>
          {severity ? (
            <>
              <p className="mt-1 text-3xl font-semibold tracking-tight">
                {cvss ? cvss.toFixed(1) : severityLabels[severity]}{" "}
                {cvss && <span className="text-base font-normal text-ink-3">out of 10</span>}
              </p>
              {cvss && <Meter value={cvss / 10} className={statusStyles[severity].bg} />}
              <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
                {severityLabels[severity]} on the CVSS scale. It measures how bad an attack would be, not how likely.
              </p>
            </>
          ) : (
            <Missing>Nobody has rated it yet, so it could turn out to be serious.</Missing>
          )}
        </div>
      </div>

      {cvssVector && metrics.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="text-[13px] text-ink-3">Attack details</h3>
          <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            {metrics.map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-ink-2">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 font-mono text-xs break-all text-ink-3">
            <span className="sr-only">CVSS {version} vector: </span>
            {cvssVector}
          </p>
        </div>
      )}
    </Panel>
  );
}
