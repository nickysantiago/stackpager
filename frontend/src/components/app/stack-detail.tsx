"use client";

import { Check, CircleCheck, Mail, Pause, Pencil, Play, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { newsLabels, severityLabels } from "@/lib/alerts";
import { categories, resolveTools } from "@/lib/catalog";
import { useAlerts, useSummary } from "@/lib/matches";
import { deleteStack, setHandled, setPaused, useStacks } from "@/lib/stack-store";
import { stackStatus, type Stack } from "@/lib/stacks";
import { listNames } from "@/lib/text";
import { ActivityStrip } from "../activity-strip";
import { AlertRow } from "../alert-row";
import { buttonClass } from "../button";
import { StatusDot, statusLabels, statusStyles } from "../status";
import { ToolIcon } from "../tool-icon";
import { LoadError } from "./load-error";
import { LoadingPanel, PageHeader, Panel } from "./panel";
import { PAGE, ShowMore } from "./show-more";
import { StackNotFound } from "./stack-not-found";

function DeleteButton({ stack }: { stack: Stack }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  return (
    <>
      <button
        type="button"
        className={buttonClass("ghost", "sm", "px-2")}
        aria-label="Delete stack"
        title="Delete stack"
        onClick={() => dialog.current?.showModal()}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-surface p-6 text-ink backdrop:bg-black/60"
      >
        <h2 id="delete-title" className="text-lg font-medium">
          Delete {stack.name}?
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Monitoring stops and its alert history is removed. You can&apos;t undo this.
        </p>
        <form method="dialog" className="mt-6 flex justify-end gap-2">
          <button className={buttonClass("secondary", "md")}>Keep stack</button>
          <button
            type="button"
            className={buttonClass("danger", "md")}
            onClick={() => {
              router.push("/stacks");
              deleteStack(stack.id);
            }}
          >
            Delete stack
          </button>
        </form>
      </dialog>
    </>
  );
}

type Notice = "created" | "saved";

function SavedNotice({ notice, stack, onDismiss }: { notice: Notice; stack: Stack; onDismiss: () => void }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-clear/30 bg-clear/8 px-5 py-4">
      <CircleCheck className="mt-0.5 size-5 shrink-0 text-clear" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{notice === "created" ? "Stack created" : "Changes saved"}</p>
        <p className="mt-0.5 break-words text-ink-2">
          {stack.paused
            ? "This stack is still paused, so it won't send alerts until you resume it."
            : `Alerts for ${stack.toolIds.length} ${stack.toolIds.length === 1 ? "tool" : "tools"} will go to ${listNames(stack.rules.emails)}.`}
        </p>
      </div>
      <button type="button" aria-label="Dismiss" className="text-ink-3 hover:text-ink" onClick={onDismiss}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function StackDetail({ id, notice }: { id: string; notice?: Notice }) {
  const stacks = useStacks();
  const router = useRouter();
  const [showHandled, setShowHandled] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const stack = stacks?.find((entry) => entry.id === id);
  const view = showHandled ? "all" : "open";
  const summary = useSummary(stacks).data?.stacks[id];
  const { data, failed, retry } = useAlerts(stack ? [stack] : null, view, limit);

  if (!stacks) return <LoadingPanel />;
  if (!stack) return <StackNotFound />;

  const status = stackStatus(stack, summary);
  const handledCount = data ? data.counts.all - data.counts.open : 0;
  // What was just handled goes right away, without waiting for the new list.
  const visible = data?.alerts.filter((alert) => showHandled || !stack.handled.includes(alert.id)) ?? [];
  const withoutVersion = resolveTools(stack.toolIds).filter((tool) => tool.version && !stack.versions[tool.id]);
  const partlyWatched = resolveTools(stack.toolIds).filter(({ coverage }) => coverage === "partial");
  const { rules } = stack;
  const editHref = `/stacks/${stack.id}/edit`;

  return (
    <div className="space-y-6">
      {notice && (
        <SavedNotice
          notice={notice}
          stack={stack}
          onDismiss={() => router.replace(`/stacks/${stack.id}`, { scroll: false })}
        />
      )}

      <PageHeader
        title={
          <span className="flex items-center gap-3.5">
            <StatusDot status={status} className="size-3" />
            <span className="break-words">{stack.name}</span>
            {status && (
              <span className={`text-sm font-normal tracking-normal ${statusStyles[status].text}`}>
                {statusLabels[status]}
              </span>
            )}
          </span>
        }
      >
        <Link href={editHref} className={buttonClass("secondary", "sm")}>
          <Pencil className="size-4" aria-hidden="true" />
          Edit
        </Link>
        <button
          type="button"
          className={buttonClass("secondary", "sm")}
          onClick={() => setPaused(stack.id, !stack.paused)}
        >
          {stack.paused ? (
            <Play className="size-4" aria-hidden="true" />
          ) : (
            <Pause className="size-4" aria-hidden="true" />
          )}
          {stack.paused ? "Resume" : "Pause"}
        </button>
        <DeleteButton stack={stack} />
      </PageHeader>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-6">
          <Panel className="p-5">
            <h2 className="text-sm font-medium">Vulnerabilities by week</h2>
            <p className="mt-1 mb-5 text-[13px] text-ink-3">
              Taller bars are more severe. Short gray bars are quiet weeks.
            </p>
            {summary ? <ActivityStrip weeks={summary.weeks} className="h-14" /> : <div className="h-14" />}
            <div className="mt-2 flex justify-between text-xs text-ink-3">
              <span>A year ago</span>
              <span>This week</span>
            </div>
          </Panel>

          <Panel>
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
              <h2 className="text-sm font-medium">
                {showHandled ? "All alerts" : "Open alerts"}{" "}
                {data && <span className="text-ink-3 tabular-nums">{data.counts[view].toLocaleString("en-US")}</span>}
              </h2>
              {handledCount > 0 && (
                <button
                  type="button"
                  className="text-[13px] text-ink-2 hover:text-ink"
                  onClick={() => {
                    setShowHandled(!showHandled);
                    setLimit(PAGE);
                  }}
                >
                  {showHandled ? "Hide handled" : `Show ${handledCount} handled`}
                </button>
              )}
            </div>
            {withoutVersion.length > 0 && (
              <p className="border-b border-line px-5 py-3 text-[13px] text-ink-2">
                {withoutVersion.length > 3
                  ? `${withoutVersion.length} tools have no version`
                  : `${listNames(withoutVersion.map(({ name }) => name))} ${withoutVersion.length === 1 ? "has" : "have"} no version`}
                , so only recent alerts are shown for {withoutVersion.length === 1 ? "it" : "them"}, whether or not
                you&apos;re affected.{" "}
                <Link
                  href={editHref}
                  className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink-3"
                >
                  Add {withoutVersion.length === 1 ? "a version" : "versions"}
                </Link>
              </p>
            )}
            {!data ? (
              failed ? (
                <LoadError onRetry={retry} />
              ) : (
                <div className="h-52 animate-pulse" />
              )
            ) : visible.length === 0 ? (
              <p className="px-5 py-14 text-center text-sm text-ink-2">
                Nothing needs your attention. New alerts will show up here and in your inbox.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {visible.map((alert) => {
                  const handled = stack.handled.includes(alert.id);
                  return (
                    <AlertRow
                      key={alert.id}
                      alert={alert}
                      handled={handled}
                      action={
                        <button
                          type="button"
                          className={buttonClass(handled ? "ghost" : "secondary", "sm")}
                          onClick={() => setHandled(stack.id, alert.id, !handled)}
                        >
                          {!handled && <Check className="size-4" aria-hidden="true" />}
                          {handled ? "Reopen" : "Mark handled"}
                        </button>
                      }
                    />
                  );
                })}
              </ul>
            )}
            {data && (
              <ShowMore
                shown={data.alerts.length}
                total={data.counts[view]}
                onMore={() => setLimit(data.alerts.length + PAGE)}
              />
            )}
          </Panel>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-1">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">
                Tools <span className="text-ink-3 tabular-nums">{stack.toolIds.length}</span>
              </h2>
              <Link href={editHref} aria-label="Edit tools" className="text-[13px] text-ink-2 hover:text-ink">
                Edit
              </Link>
            </div>
            <dl className="mt-4 space-y-4">
              {categories.map((category) => {
                const tools = category.tools.filter((tool) => stack.toolIds.includes(tool.id));
                if (tools.length === 0) return null;
                return (
                  <div key={category.id}>
                    <dt className="text-[13px] text-ink-3">{category.name}</dt>
                    {tools.map((tool) => (
                      <dd key={tool.id} className="mt-2 flex items-center gap-2.5 text-sm">
                        <ToolIcon tool={tool} colored className="size-4 shrink-0" />
                        {tool.name}
                        <span className="ml-auto min-w-0 text-right text-[13px] break-words text-ink-3">
                          {tool.coverage === "none" ? "Not watched yet" : stack.versions[tool.id]}
                        </span>
                      </dd>
                    ))}
                  </div>
                );
              })}
            </dl>
            {partlyWatched.length > 0 && (
              <p className="mt-4 border-t border-line pt-4 text-[13px] text-ink-3">
                Only some vulnerabilities are collected for {listNames(partlyWatched.map(({ name }) => name))} so far.
              </p>
            )}
          </Panel>

          <Panel className="p-5 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Alert settings</h2>
              <Link
                href={`${editHref}?step=alerts`}
                aria-label="Edit alert settings"
                className="text-[13px] text-ink-2 hover:text-ink"
              >
                Edit
              </Link>
            </div>
            <dl className="mt-4 space-y-4">
              <div>
                <dt className="text-[13px] text-ink-3">Email</dt>
                {rules.emails.map((email) => (
                  <dd key={email} className="mt-1.5 flex items-center gap-2.5">
                    <Mail className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
                    <span className="min-w-0 break-all">{email}</span>
                  </dd>
                ))}
              </div>
              <div>
                <dt className="text-[13px] text-ink-3">Vulnerabilities</dt>
                <dd className="mt-1">
                  {rules.minSeverity === "low"
                    ? "Every severity"
                    : rules.minSeverity === "critical"
                      ? "Critical only"
                      : `${severityLabels[rules.minSeverity]} and above`}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-ink-3">News</dt>
                <dd className="mt-1">
                  {rules.news.length === 0 ? "None" : rules.news.map((kind) => newsLabels[kind]).join(", ")}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-ink-3">Timing</dt>
                <dd className="mt-1">{rules.timing === "instant" ? "As soon as it's found" : "Once a day"}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}
