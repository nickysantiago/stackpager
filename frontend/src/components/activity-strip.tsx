"use client";

import { useState } from "react";
import { SAMPLE_TODAY, formatDate, severityLabels, worstSeverity, type Alert, type Severity } from "@/lib/alerts";
import { statusStyles } from "./status";

const DAY = 86_400_000;
const WEEK = 7 * DAY;

type Week = { start: string; alerts: Alert[]; worst: Severity | null };

function groupByWeek(alerts: Alert[], weeks: number): Week[] {
  const end = Date.parse(SAMPLE_TODAY) + DAY;
  return Array.from({ length: weeks }, (_, index) => {
    const from = end - (weeks - index) * WEEK;
    const inWeek = alerts.filter((alert) => {
      const at = Date.parse(alert.published);
      return at >= from && at < from + WEEK;
    });
    return {
      start: new Date(from).toISOString().slice(0, 10),
      alerts: inWeek,
      worst: worstSeverity(inWeek),
    };
  });
}

// Height repeats what the color says, so severity reads without color vision.
const heights: Record<Severity, string> = {
  critical: "h-full",
  high: "h-4/5",
  medium: "h-3/5",
  low: "h-1/2",
};

type Props = {
  alerts: Alert[];
  weeks: number;
  className?: string;
};

/** One bar per week, sized and colored by the worst vulnerability published that week. */
export function ActivityStrip({ alerts, weeks, className = "h-7" }: Props) {
  const [hovered, setHovered] = useState<number | null>(null);
  const data = groupByWeek(alerts, weeks);
  const busy = data.filter((week) => week.worst).length;
  const active = hovered === null ? null : data[hovered];

  return (
    <div className="relative" onPointerLeave={() => setHovered(null)}>
      <div
        className={`flex items-end ${className}`}
        role="img"
        aria-label={`Vulnerabilities published in ${busy} of the last ${weeks} weeks`}
      >
        {data.map((week, index) => (
          <span
            key={week.start}
            className="group flex h-full min-w-0 flex-1 items-end px-px"
            onPointerEnter={() => setHovered(index)}
          >
            <span
              className={`w-full rounded-[2px] transition-opacity group-hover:opacity-70 ${
                week.worst ? `${heights[week.worst]} ${statusStyles[week.worst].bg}` : "h-1/3 bg-line-strong"
              }`}
            />
          </span>
        ))}
      </div>
      {active && hovered !== null && (
        <div
          className="pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-64 rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl shadow-black/40 light:shadow-black/10"
          style={hovered < weeks / 2 ? { left: `${(hovered / weeks) * 100}%` } : { right: `${((weeks - hovered - 1) / weeks) * 100}%` }}
        >
          {active.alerts.length === 0 ? (
            <p className="font-medium">Nothing published</p>
          ) : (
            active.alerts.map((alert) => (
              <p key={alert.id} className="font-medium">
                {alert.kind === "vulnerability" && (
                  <span className={statusStyles[alert.severity].text}>{severityLabels[alert.severity]}: </span>
                )}
                {alert.title}
              </p>
            ))
          )}
          <p className="mt-0.5 text-ink-3">Week of {formatDate(active.start)}</p>
        </div>
      )}
    </div>
  );
}
