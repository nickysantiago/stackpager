"use client";

import { useState } from "react";
import { formatDate, type Severity } from "@/lib/alerts";
import type { Week } from "@/lib/stacks";
import { statusLabels, statusStyles } from "./status";

// Height repeats what the color says, so severity reads without color vision.
const heights: Record<Severity | "unrated", string> = {
  critical: "h-full",
  high: "h-4/5",
  medium: "h-3/5",
  low: "h-1/2",
  unrated: "h-1/2",
};

const barClass = ({ count, worst }: Week) =>
  count === 0 ? "h-1/4 bg-line-strong" : `${heights[worst ?? "unrated"]} ${statusStyles[worst ?? "unrated"].bg}`;

/** One bar per week, sized and colored by the worst vulnerability published that week. */
export function ActivityStrip({ weeks, className = "h-7" }: { weeks: Week[]; className?: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const busy = weeks.filter(({ count }) => count > 0).length;
  const active = hovered === null ? undefined : weeks[hovered];

  return (
    <div className="relative" onPointerLeave={() => setHovered(null)}>
      <div
        className={`flex items-end ${className}`}
        role="img"
        aria-label={`Vulnerabilities published in ${busy} of the last ${weeks.length} weeks`}
      >
        {weeks.map((week, index) => (
          <span
            key={week.start}
            className="group flex h-full min-w-0 flex-1 items-end px-px"
            onPointerEnter={() => setHovered(index)}
          >
            <span className={`w-full rounded-[2px] transition-opacity group-hover:opacity-70 ${barClass(week)}`} />
          </span>
        ))}
      </div>
      {active && hovered !== null && (
        <div
          className="pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-64 space-y-1 rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl shadow-black/40 light:shadow-black/10"
          style={
            hovered < weeks.length / 2
              ? { left: `${(hovered / weeks.length) * 100}%` }
              : { right: `${((weeks.length - hovered - 1) / weeks.length) * 100}%` }
          }
        >
          {active.count === 0 && <p className="font-medium">Nothing published</p>}
          {active.top.map(({ title, severity }, index) => (
            <p key={index} className="line-clamp-2 font-medium break-words">
              <span className={statusStyles[severity ?? "unrated"].text}>{statusLabels[severity ?? "unrated"]}: </span>
              {title}
            </p>
          ))}
          {active.count > active.top.length && (
            <p className="text-ink-2">And {(active.count - active.top.length).toLocaleString("en-US")} more</p>
          )}
          <p className="text-ink-3">Week of {formatDate(active.start)}</p>
        </div>
      )}
    </div>
  );
}
