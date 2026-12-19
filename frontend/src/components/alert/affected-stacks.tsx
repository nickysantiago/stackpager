"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { getTool, type Tool } from "@/lib/catalog";
import { useExplanation, type Explanation } from "@/lib/matches";
import { setHandled, useStacks } from "@/lib/stack-store";
import type { Stack } from "@/lib/stacks";
import { listNames } from "@/lib/text";
import { versionHint } from "@/lib/versions";
import { LoadError } from "../app/load-error";
import { Panel } from "../app/panel";
import { buttonClass } from "../button";

type Entry = Explanation["stacks"][number];
type ToolResult = Entry["tools"][number];

/** What we know about the version, such as "Runs PostgreSQL 18.3, which is affected". */
function describeVersion({ id, version, answer }: ToolResult) {
  const tool = getTool(id);
  if (!version) return tool?.version ? `No ${tool.name} version entered, so check which one you run` : null;
  const runs = `Runs ${tool?.name} ${version}`;
  if (answer === "yes") return `${runs}, which is affected`;
  if (answer === "no") return `${runs}, which isn't affected`;
  if (tool && versionHint(tool, version)) return `${runs}. Enter the full version to find out if that's affected`;
  return `${runs}. The source doesn't say clearly if that's affected`;
}

const reasons: Record<NonNullable<ToolResult["reason"]>, string | null> = {
  severity: "Not alerted, because the severity is below this stack's setting",
  unrated: "Not alerted, because nobody has rated its severity yet",
  news: "Not alerted, because this kind of news is off for this stack",
  before: "Not alerted, because it's from before this stack's alerts start",
  old: "Not alerted, because it's from before you added this tool",
  // The version already says it.
  version: null,
};

function describe(stack: Stack, { alerted, tools }: Entry, handled: boolean) {
  const main =
    tools.find(({ reason }) => reason === null) ?? tools.find(({ reason }) => reason !== "version") ?? tools[0];
  const state = alerted
    ? `${handled ? "Handled" : "Open"}${stack.paused ? ", monitoring is paused" : ""}`
    : main.reason && reasons[main.reason];
  return { main, lines: [state, describeVersion(main)].filter((line) => line !== null) };
}

function StackEntry({ stack, entry, alertId }: { stack: Stack; entry: Entry; alertId: string }) {
  const handled = stack.handled.includes(alertId);
  const { main, lines } = describe(stack, entry, handled);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
      <div className="min-w-0 text-sm">
        <Link href={`/stacks/${stack.id}`} className="font-medium break-words underline-offset-4 hover:underline">
          {stack.name}
        </Link>
        {lines.map((line) => (
          <p key={line} className="mt-0.5 text-[13px] text-ink-3">
            {line}
          </p>
        ))}
        {main.answer === "yes" && main.version && <p className="mt-0.5 text-[13px] text-ink-2">{main.action}</p>}
      </div>
      {entry.alerted ? (
        <button
          type="button"
          aria-label={`${handled ? "Reopen" : "Mark handled"} in ${stack.name}`}
          className={buttonClass(handled ? "ghost" : "secondary", "sm")}
          onClick={() => setHandled(stack.id, alertId, !handled)}
        >
          {!handled && <Check className="size-4" aria-hidden="true" />}
          {handled ? "Reopen" : "Mark handled"}
        </button>
      ) : main.reason === "old" ? (
        <Link
          href={`/stacks/${stack.id}/edit`}
          aria-label={`Edit versions in ${stack.name}`}
          className={buttonClass("ghost", "sm")}
        >
          Edit versions
        </Link>
      ) : (
        // Nothing to change when it's the version or the date that rules it out.
        main.reason !== "version" &&
        main.reason !== "before" && (
          <Link
            href={`/stacks/${stack.id}/edit?step=alerts`}
            aria-label={`Change alert settings for ${stack.name}`}
            className={buttonClass("ghost", "sm")}
          >
            Change settings
          </Link>
        )
      )}
    </li>
  );
}

/** Includes paused stacks and ones that aren't alerted, because they still run the tool. */
export function AffectedStacks({ alertId, tools }: { alertId: string; tools: Tool[] }) {
  const stacks = useStacks();
  const { data, failed, retry } = useExplanation(stacks, alertId);
  const toolNames = listNames(
    tools.map(({ name }) => name),
    "or",
  );
  const entries = (data?.stacks ?? []).flatMap((entry) => {
    const stack = stacks?.find(({ id }) => id === entry.id);
    return stack ? [{ entry, stack }] : [];
  });

  return (
    <Panel>
      <div className="px-5 pt-5 pb-4">
        <h2 className="text-sm font-medium">
          Your stacks {data && <span className="text-ink-3 tabular-nums">{entries.length}</span>}
        </h2>
        {entries.length > 0 && <p className="mt-1 text-[13px] text-ink-3">Stacks that use {toolNames}.</p>}
      </div>
      {!data ? (
        failed ? (
          <LoadError onRetry={retry} />
        ) : (
          <div className="h-16" />
        )
      ) : entries.length === 0 ? (
        <div className="border-t border-line px-5 py-8 text-center text-sm text-ink-2">
          <p>None of your stacks use {toolNames}.</p>
          <Link href={`/stacks/new?tools=${tools[0]?.id}`} className={buttonClass("secondary", "sm", "mt-4")}>
            Create a stack with {tools[0]?.name}
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {entries.map(({ entry, stack }) => (
            <StackEntry key={stack.id} stack={stack} entry={entry} alertId={alertId} />
          ))}
        </ul>
      )}
    </Panel>
  );
}
