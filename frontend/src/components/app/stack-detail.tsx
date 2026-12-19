"use client";

import { Check, CircleCheck, Mail, Pause, Pencil, Play, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { formatDate, newsLabels, severityLabels } from "@/lib/alerts";
import { categories, resolveTools } from "@/lib/catalog";
import { useSummary } from "@/lib/matches";
import { deleteStack, setHandled, setPaused, useStacks } from "@/lib/stack-store";
import { NEW_STACK_DAYS, stackStatus, type Stack } from "@/lib/stacks";
import { listNames } from "@/lib/text";
import { AlertRow } from "../alert-row";
import { buttonClass } from "../button";
import { MonthChart } from "../month-chart";
import { StatusDot, statusLabels, statusStyles } from "../status";
import { ToolIcon } from "../tool-icon";
import { AlertList } from "./alert-list";
import { LoadingPanel, PageHeader, Panel } from "./panel";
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

const empty = {
  open: "Nothing needs your attention. New alerts will show up here.",
  handled: "You haven't marked any of this stack's alerts as handled.",
  all: "No alerts for this stack yet.",
};

function SavedNotice({ notice, stack, onDismiss }: { notice: Notice; stack: Stack; onDismiss: () => void }) {
  const created = notice === "created";
  const tools = `${stack.toolIds.length} ${stack.toolIds.length === 1 ? "tool" : "tools"}`;
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-clear/30 bg-clear/8 px-5 py-4">
      <CircleCheck className="mt-0.5 size-5 shrink-0 text-clear" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium break-words">{created ? `${stack.name} is ready` : "Changes saved"}</p>
        {created && (
          <p className="mt-0.5 text-ink-2">
            To get you started, the list below has the most recent vulnerabilities for your stack, from the last{" "}
            {NEW_STACK_DAYS} days.
          </p>
        )}
        <p className="mt-0.5 break-words text-ink-2">
          {stack.paused
            ? "This stack is still paused, so it won't send alerts until you resume it."
            : `${created ? "New alerts" : "Alerts"} for ${tools} will go to ${listNames(stack.rules.emails)}.`}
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
  const stack = stacks?.find((entry) => entry.id === id);
  const summary = useSummary(stacks).data?.stacks[id];

  if (!stacks) return <LoadingPanel />;
  if (!stack) return <StackNotFound />;

  const status = stackStatus(stack, summary);
  const withoutVersion = resolveTools(stack.toolIds).filter((tool) => tool.version && !stack.versions[tool.id]);
  const versionsUnknown = stack.toolIds.some((toolId) => !stack.versions[toolId]);
  const partlyWatched = resolveTools(stack.toolIds).filter(({ coverage }) => coverage === "partial");
  const { rules } = stack;
  const editHref = `/stacks/${stack.id}/edit`;
  const versionNotice = withoutVersion.length > 0 && (
    <p className="border-b border-line px-5 py-3 text-[13px] text-ink-2">
      {withoutVersion.length > 3
        ? `${withoutVersion.length} tools have no version`
        : `${listNames(withoutVersion.map(({ name }) => name))} ${withoutVersion.length === 1 ? "has" : "have"} no version`}
      , so only recent alerts are shown for {withoutVersion.length === 1 ? "it" : "them"}, whether or not you&apos;re
      affected.{" "}
      <Link
        href={editHref}
        className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink-3"
      >
        Add {withoutVersion.length === 1 ? "a version" : "versions"}
      </Link>
    </p>
  );

  return (
    <div className="space-y-6">
      {notice && (
        <SavedNotice
          notice={notice}
          stack={stack}
          onDismiss={() => {
            // Filters stay in the address.
            const params = new URLSearchParams(window.location.search);
            params.delete("created");
            params.delete("saved");
            router.replace(`/stacks/${stack.id}?${params}`.replace(/\?$/, ""), { scroll: false });
          }}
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

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-6">
          <Panel className="p-5">
            <h2 className="text-sm font-medium">Vulnerabilities by month</h2>
            <p className="mt-1 mb-6 text-[13px] text-ink-3">
              Published for this stack&apos;s tools in the past year.
              {versionsUnknown && " Tools without a version count in full, so not all of these affect you."}
              {stack.alertsSince && ` Alerts for this stack start on ${formatDate(stack.alertsSince)}.`}
            </p>
            {summary ? <MonthChart months={summary.months} /> : <div className="h-46" />}
          </Panel>

          <AlertList title="Alerts" stacks={[stack]} notice={versionNotice} empty={empty}>
            {(alert, handled) => (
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
            )}
          </AlertList>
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
