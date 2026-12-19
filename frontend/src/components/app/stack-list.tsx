"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import type { Alert } from "@/lib/alerts";
import { resolveTools } from "@/lib/catalog";
import { useSummary, type Summary } from "@/lib/matches";
import { useStacks } from "@/lib/stack-store";
import { stackStatus, type Stack, type StackStatus, type StackSummary } from "@/lib/stacks";
import { ActivityStrip } from "../activity-strip";
import { AlertBadge } from "../alert-row";
import { buttonClass } from "../button";
import { StatusDot, statusLabels, statusStyles } from "../status";
import { ToolIconRow } from "../tool-icon";
import { LoadError } from "./load-error";
import { LoadingPanel, PageHeader, Panel } from "./panel";

const WEEKS = 26;

function statusText(status: StackStatus | null, summary: StackSummary | undefined) {
  if (!status || !summary) return status === "paused" ? "Paused" : "Status unknown";
  if (status === "paused" || status === "clear") return statusLabels[status];
  return `${statusLabels[status]}, ${summary.openVulnerabilities.toLocaleString("en-US")} open`;
}

function StackRow({ stack, summary }: { stack: Stack; summary: StackSummary | undefined }) {
  const status = stackStatus(stack, summary);
  const tools = resolveTools(stack.toolIds);
  return (
    <li className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-raised/50 md:grid-cols-[auto_minmax(0,1fr)_11rem_auto]">
      <StatusDot status={status} />
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-medium">
          <Link href={`/stacks/${stack.id}`} className="after:absolute after:inset-0 after:rounded-xl">
            {stack.name}
          </Link>
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className={`text-[13px] ${status ? statusStyles[status].text : "text-ink-3"}`}>
            {statusText(status, summary)}
          </span>
          <ToolIconRow tools={tools} />
        </div>
      </div>
      <div className={`relative z-10 hidden md:block ${stack.paused ? "opacity-40" : ""}`}>
        {summary && <ActivityStrip weeks={summary.weeks.slice(-WEEKS)} />}
      </div>
      <ChevronRight className="size-4 text-ink-3" aria-hidden="true" />
    </li>
  );
}

function StatusSummary({ stacks, summary }: { stacks: Stack[]; summary: Summary }) {
  const statuses = stacks.map((stack) => stackStatus(stack, summary.stacks[stack.id]));
  const paused = statuses.filter((s) => s === "paused").length;
  const clear = statuses.filter((s) => s === "clear").length;
  const attention = stacks.length - paused - clear;
  const worst = (["critical", "high", "medium", "low", "unrated"] as const).find((s) => statuses.includes(s));
  const overall: StackStatus = worst ?? (clear > 0 ? "clear" : "paused");
  const Icon = statusStyles[overall].icon;
  const watched = new Set(stacks.filter((s) => !s.paused).flatMap((s) => s.toolIds)).size;

  return (
    <Panel className="p-5">
      <h2 className="text-sm font-medium">Current status</h2>
      <div className="mt-4 flex items-center gap-3">
        <span
          className={`grid size-11 place-items-center rounded-full ${statusStyles[overall].tint} ${statusStyles[overall].text}`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <p className="text-[15px] leading-snug font-medium">
          {attention === 0
            ? clear > 0
              ? "Nothing needs attention"
              : "Monitoring is paused"
            : `${attention} ${attention === 1 ? "stack needs" : "stacks need"} attention`}
        </p>
      </div>
      <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
        {[
          ["Needs attention", attention],
          ["All clear", clear],
          ["Paused", paused],
          ["Tools watched", watched],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between py-2.5 last:pb-0">
            <dt className="text-ink-2">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function LatestAlerts({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;
  return (
    <Panel className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Latest open alerts</h2>
        <Link href="/alerts" className="text-[13px] text-ink-2 hover:text-ink">
          View all
        </Link>
      </div>
      <ul className="mt-4 space-y-4">
        {alerts.map((alert) => (
          <li key={alert.id} className="relative">
            <p className="mb-1.5 text-sm leading-snug">
              <Link
                href={`/alerts/${alert.id}`}
                prefetch={false}
                className="line-clamp-3 break-words underline-offset-4 after:absolute after:inset-0 hover:underline"
              >
                {alert.title}
              </Link>
            </p>
            <AlertBadge alert={alert} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function StackList() {
  const stacks = useStacks();
  const { data, failed, retry } = useSummary(stacks);
  const createButton = (
    <Link href="/stacks/new" className={buttonClass()}>
      <Plus className="size-4" aria-hidden="true" />
      Create stack
    </Link>
  );

  if (!stacks || (stacks.length > 0 && !data && !failed)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Stacks">{createButton}</PageHeader>
        <LoadingPanel />
      </div>
    );
  }

  if (stacks.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Stacks" />
        <Panel className="flex flex-col items-center px-6 py-20 text-center">
          <h2 className="text-lg font-medium">Create your first stack</h2>
          <p className="mt-2 mb-6 max-w-sm text-sm text-ink-2">
            Pick the tools you run and choose how you want to hear about problems. It takes about a minute.
          </p>
          {createButton}
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Stacks">{createButton}</PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <Panel>
          <div className="hidden justify-between border-b border-line px-5 py-3 text-[13px] text-ink-3 md:flex">
            <span>
              {stacks.length} {stacks.length === 1 ? "stack" : "stacks"}
            </span>
            <span className="w-11 grow-0 basis-[12.9rem]">Last {WEEKS} weeks</span>
          </div>
          <ul className="divide-y divide-line">
            {stacks.map((stack) => (
              <StackRow key={stack.id} stack={stack} summary={data?.stacks[stack.id]} />
            ))}
          </ul>
        </Panel>
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-1">
          {data ? (
            <>
              <StatusSummary stacks={stacks} summary={data} />
              <LatestAlerts alerts={data.latest} />
            </>
          ) : (
            <Panel>
              <LoadError onRetry={retry} />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
