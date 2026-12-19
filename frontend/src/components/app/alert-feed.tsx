"use client";

import Link from "next/link";
import { useState } from "react";
import { useAlerts, type View } from "@/lib/matches";
import { useStacks } from "@/lib/stack-store";
import { AlertRow } from "../alert-row";
import { LoadError } from "./load-error";
import { LoadingPanel, PageHeader, Panel } from "./panel";
import { PAGE, ShowMore } from "./show-more";

const views: Record<View, string> = {
  open: "Open",
  vulnerabilities: "Vulnerabilities",
  news: "News",
  all: "All",
};

export function AlertFeed() {
  const stacks = useStacks();
  const [view, setView] = useState<View>("open");
  const [limit, setLimit] = useState(PAGE);
  const { data, failed, retry } = useAlerts(stacks && stacks.filter(({ paused }) => !paused), view, limit);
  const names = new Map(stacks?.map(({ id, name }) => [id, name]));

  if (!data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Alerts" />
        {failed ? (
          <Panel>
            <LoadError onRetry={retry} />
          </Panel>
        ) : (
          <LoadingPanel />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Alerts" />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter alerts">
        {(Object.keys(views) as View[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => {
              setView(key);
              setLimit(PAGE);
            }}
            className={`h-8 rounded-lg px-3 text-sm transition-colors ${
              view === key ? "bg-raised font-medium text-ink" : "text-ink-2 hover:text-ink"
            }`}
          >
            {views[key]} <span className="text-ink-3 tabular-nums">{data.counts[key].toLocaleString("en-US")}</span>
          </button>
        ))}
      </div>
      <Panel>
        {data.alerts.length === 0 ? (
          <p className="px-5 py-16 text-center text-sm text-ink-2">
            {view === "open" ? "Nothing open in your stacks." : "No alerts here yet."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {data.alerts.map((alert) => (
              <AlertRow
                key={alert.id}
                alert={alert}
                handled={!alert.open}
                footer={
                  <p className="mt-2 flex flex-wrap gap-x-3 text-[13px] text-ink-3">
                    In
                    {alert.stacks.map((id) => (
                      <Link
                        key={id}
                        href={`/stacks/${id}`}
                        prefetch={false}
                        className="relative z-10 text-ink-2 hover:text-ink"
                      >
                        {names.get(id)}
                      </Link>
                    ))}
                  </p>
                }
              />
            ))}
          </ul>
        )}
        <ShowMore
          shown={data.alerts.length}
          total={data.counts[view]}
          onMore={() => setLimit(data.alerts.length + PAGE)}
        />
      </Panel>
    </div>
  );
}
