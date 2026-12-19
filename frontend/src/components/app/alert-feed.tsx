"use client";

import Link from "next/link";
import { useState } from "react";
import type { Alert } from "@/lib/alerts";
import { useStacks } from "@/lib/stack-store";
import { stackAlerts, type Stack } from "@/lib/stacks";
import { AlertRow } from "../alert-row";
import { LoadingPanel, PageHeader, Panel } from "./panel";

const filters = {
  open: "Open",
  vulnerabilities: "Vulnerabilities",
  news: "News",
  all: "All",
};
type Filter = keyof typeof filters;

type Entry = { alert: Alert; stacks: Stack[]; open: boolean };

function collect(stacks: Stack[]): Entry[] {
  const entries = new Map<string, Entry>();
  for (const stack of stacks) {
    if (stack.paused) continue;
    const { all, open } = stackAlerts(stack);
    for (const alert of all) {
      const entry = entries.get(alert.id) ?? { alert, stacks: [], open: false };
      entry.stacks.push(stack);
      entry.open ||= open.includes(alert);
      entries.set(alert.id, entry);
    }
  }
  return [...entries.values()].sort((a, b) => b.alert.published.localeCompare(a.alert.published));
}

function matches(entry: Entry, filter: Filter) {
  if (filter === "open") return entry.open;
  if (filter === "vulnerabilities") return entry.alert.kind === "vulnerability";
  if (filter === "news") return entry.alert.kind !== "vulnerability";
  return true;
}

export function AlertFeed() {
  const stacks = useStacks();
  const [filter, setFilter] = useState<Filter>("open");

  if (!stacks) {
    return (
      <div className="space-y-6">
        <PageHeader title="Alerts" />
        <LoadingPanel />
      </div>
    );
  }

  const entries = collect(stacks);
  const visible = entries.filter((entry) => matches(entry, filter));

  return (
    <div className="space-y-6">
      <PageHeader title="Alerts" />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter alerts">
        {(Object.keys(filters) as Filter[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`h-8 rounded-lg px-3 text-sm transition-colors ${
              filter === key ? "bg-raised font-medium text-ink" : "text-ink-2 hover:text-ink"
            }`}
          >
            {filters[key]}{" "}
            <span className="text-ink-3 tabular-nums">{entries.filter((entry) => matches(entry, key)).length}</span>
          </button>
        ))}
      </div>
      <Panel>
        {visible.length === 0 ? (
          <p className="px-5 py-16 text-center text-sm text-ink-2">
            {filter === "open" ? "Nothing open. Everything has been handled." : "No alerts here yet."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map(({ alert, stacks: affected, open }) => (
              <AlertRow
                key={alert.id}
                alert={alert}
                handled={!open}
                footer={
                  <p className="mt-2 flex flex-wrap gap-x-3 text-[13px] text-ink-3">
                    In
                    {affected.map((stack) => (
                      <Link
                        key={stack.id}
                        href={`/stacks/${stack.id}`}
                        className="relative z-10 text-ink-2 hover:text-ink"
                      >
                        {stack.name}
                      </Link>
                    ))}
                  </p>
                }
              />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
