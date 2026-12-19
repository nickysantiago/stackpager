"use client";

import { useState, type KeyboardEvent } from "react";
import { ratings } from "@/lib/filters";
import type { Month } from "@/lib/stacks";
import { statusLabels, statusStyles } from "./status";

// Only critical ones stand out. The severity colors are too close to each other
// to be told apart as slices of one bar, so the rest is in the details.
const CRITICAL = "bg-critical";
const OTHER = "bg-ink-3";

const totalOf = ({ severities }: Month) => Object.values(severities).reduce((total, count) => total + count, 0);
const format = (count: number) => count.toLocaleString("en-US");
const vulnerabilities = (count: number) => `${format(count)} ${count === 1 ? "vulnerability" : "vulnerabilities"}`;
const monthName = ({ month }: Month, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

/** The next round number that's easy to halve, for the top of the scale. */
function roundUp(value: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return [2, 4, 6, 8, 10, 20].map((step) => step * size).find((step) => step >= value)!;
}

type Props = {
  months: Month[];
  /** Just small gray bars, for use in a list. */
  compact?: boolean;
};

/** How many vulnerabilities were published each month. The last month isn't over yet. */
export function MonthChart({ months, compact = false }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const totals = months.map(totalOf);
  const most = Math.max(...totals);
  const top = compact ? Math.max(most, 1) : roundUp(most);
  const summary = `${vulnerabilities(totals.reduce((sum, count) => sum + count, 0))} published in the last ${months.length} months`;
  const month = active === null ? undefined : months[active];

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((current) => Math.min(Math.max((current ?? months.length) + step, 0), months.length - 1));
  }

  const bars = (
    <div
      className="relative flex min-w-0 flex-1"
      role="img"
      aria-label={summary}
      tabIndex={compact ? undefined : 0}
      onKeyDown={compact ? undefined : onKeyDown}
      onFocus={(event) => event.currentTarget.matches(":focus-visible") && setActive(months.length - 1)}
      onBlur={() => setActive(null)}
      onPointerLeave={() => setActive(null)}
    >
      {months.map((entry, index) => {
        const total = totals[index]!;
        // In a list, the stack's status is right next to it, and slices would be too thin to see.
        const critical = compact ? 0 : entry.severities.critical;
        return (
          <div key={entry.month} className="min-w-0 flex-1" onPointerEnter={() => setActive(index)}>
            <div
              className={`flex items-end justify-center border-b border-line-strong ${compact ? "h-7 px-px" : "h-32 px-0.5"}`}
            >
              {total > 0 && (
                <div
                  className={`flex min-h-1 w-full max-w-6 flex-col gap-0.5 overflow-hidden transition-opacity ${
                    compact ? "rounded-t-[2px]" : "rounded-t"
                  } ${active === null || active === index ? "" : "opacity-50"}`}
                  style={{ height: `${(total / top) * 100}%` }}
                >
                  {total > critical && <div className={OTHER} style={{ flex: total - critical }} />}
                  {critical > 0 && <div className={`min-h-0.5 ${CRITICAL}`} style={{ flex: critical }} />}
                </div>
              )}
            </div>
            {!compact && (
              <p className="mt-2 text-center text-xs text-ink-3">
                {monthName(entry, { month: "short" }).slice(0, 1)}
                <span className="max-sm:hidden">{monthName(entry, { month: "short" }).slice(1)}</span>
              </p>
            )}
          </div>
        );
      })}
      {month && active !== null && (
        <div
          className="pointer-events-none absolute bottom-full z-20 mb-2 w-max space-y-1 rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl shadow-black/40 light:shadow-black/10"
          style={
            active < months.length / 2
              ? { left: `${(active / months.length) * 100}%` }
              : { right: `${((months.length - active - 1) / months.length) * 100}%` }
          }
        >
          <p className="text-ink-3">
            {monthName(month, { month: "long", year: "numeric" })}
            {active === months.length - 1 && " so far"}
          </p>
          <p className="font-medium">{totals[active] === 0 ? "Nothing published" : vulnerabilities(totals[active]!)}</p>
          {ratings
            .filter((rating) => month.severities[rating] > 0)
            .map((rating) => {
              const Icon = statusStyles[rating].icon;
              return (
                <p key={rating} className="flex items-center gap-1.5 text-ink-2">
                  <Icon className={`size-3.5 ${statusStyles[rating].text}`} aria-hidden="true" />
                  <span className="font-medium text-ink tabular-nums">{format(month.severities[rating])}</span>
                  {statusLabels[rating]}
                </p>
              );
            })}
        </div>
      )}
    </div>
  );
  if (compact) return bars;

  return (
    <div>
      <div className="flex gap-3">
        <div
          className="flex h-32 flex-col justify-between text-right text-xs text-ink-3 tabular-nums"
          aria-hidden="true"
        >
          {[top, top / 2, 0].map((tick) => (
            <span key={tick} className="leading-none first:-mt-1.5 last:-mb-1.5">
              {format(tick)}
            </span>
          ))}
        </div>
        <div className="relative flex min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0 h-32" aria-hidden="true">
            <div className="h-1/2 border-y border-line" />
          </div>
          {bars}
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-hidden="true">
        {[
          [CRITICAL, "Critical"],
          [OTHER, "All other severities"],
        ].map(([color, label]) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-[2px] ${color}`} />
            {label}
          </li>
        ))}
      </ul>
      {/* Hidden by a wrapper, because a table never gets narrower than its text. */}
      <div className="sr-only">
        <table>
          <caption>Vulnerabilities by month</caption>
          <thead>
            <tr>
              {["Month", "Total", ...ratings.map((rating) => statusLabels[rating])].map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((entry, index) => (
              <tr key={entry.month}>
                <th scope="row">{monthName(entry, { month: "long", year: "numeric" })}</th>
                <td>{totals[index]}</td>
                {ratings.map((rating) => (
                  <td key={rating}>{entry.severities[rating]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
