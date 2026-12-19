"use client";

import { useState, type ReactNode } from "react";
import { isFiltered, toQuery, useFilters, type Status } from "@/lib/filters";
import { useAlerts, type StackAlert } from "@/lib/matches";
import type { Stack } from "@/lib/stacks";
import { buttonClass } from "../button";
import { AlertFilters } from "./alert-filters";
import { LoadError } from "./load-error";
import { LoadingPanel, Panel } from "./panel";

/** How many alerts to show at first, and to add each time. */
const PAGE = 25;
/** The most the API gives at once. */
const MAX = 1000;

type Props = {
  title?: string;
  stacks: Stack[];
  /** Goes between the filters and the alerts. */
  notice?: ReactNode;
  /** What to say when there's nothing, and no filter is the reason. */
  empty: Record<Status, string>;
  children: (alert: StackAlert, handled: boolean) => ReactNode;
};

/** Alerts of one or more stacks, with filters and sorting. */
export function AlertList({ title, stacks, notice, empty, children }: Props) {
  const [filters, changeFilters] = useFilters();
  const [limit, setLimit] = useState(PAGE);
  const { data, asked, loading, failed, retry } = useAlerts(stacks, toQuery(filters), limit);

  if (!data || !asked || (failed && loading)) {
    return failed ? (
      <Panel>
        <LoadError onRetry={retry} />
      </Panel>
    ) : (
      <LoadingPanel />
    );
  }

  const isHandled = ({ id, stacks: ids }: StackAlert) =>
    stacks.every((stack) => !ids.includes(stack.id) || stack.handled.includes(id));
  // What was just handled or reopened goes right away, without waiting for the new list.
  const visible = data.alerts.filter(
    (alert) => asked.status === "all" || isHandled(alert) === (asked.status === "handled"),
  );
  const total = data.counts.status[filters.status];

  return (
    <Panel>
      <AlertFilters
        title={title}
        filters={filters}
        counts={data.counts}
        onChange={(changes) => {
          changeFilters(changes);
          setLimit(PAGE);
        }}
      />
      <p className="sr-only" aria-live="polite">
        {total === 1 ? "1 alert" : `${total} alerts`}
      </p>
      {notice}
      {/* The previous list stays while a new one loads. It only fades if that takes a moment. */}
      <div className={loading ? "opacity-50 transition-opacity delay-200 duration-200" : ""}>
        {visible.length > 0 ? (
          <ul className="divide-y divide-line">{visible.map((alert) => children(alert, isHandled(alert)))}</ul>
        ) : loading ? (
          <div className="h-40" />
        ) : isFiltered(filters) ? (
          <div className="px-5 py-14 text-center text-sm">
            <p>No alerts match these filters.</p>
            <p className="mt-1 text-ink-2">Alerts that a stack&apos;s settings leave out aren&apos;t in this list.</p>
            <button
              type="button"
              className={buttonClass("secondary", "sm", "mt-4")}
              onClick={() => changeFilters({ types: [], severities: [], tools: [], reported: "" })}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <p className="px-5 py-14 text-center text-sm text-ink-2">{empty[filters.status]}</p>
        )}
      </div>
      {data.alerts.length < total && !loading && (
        <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3.5 text-[13px] text-ink-3">
          <p className="tabular-nums">
            Showing {data.alerts.length.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
          </p>
          {data.alerts.length < MAX && (
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => setLimit(data.alerts.length + PAGE)}
            >
              Show more
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}
