"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import type { Alert } from "@/lib/alerts";
import { setHandled, useStacks } from "@/lib/stack-store";
import { passesRules, type Stack } from "@/lib/stacks";
import { Panel } from "../app/panel";
import { buttonClass } from "../button";

function describe(stack: Stack, alert: Alert) {
  if (!passesRules(alert, stack.rules)) {
    return alert.kind === "vulnerability"
      ? "Not alerted, because the severity is below this stack's setting"
      : "Not alerted, because this kind of news is off for this stack";
  }
  const state = stack.handled.includes(alert.id) ? "Handled" : "Open";
  return stack.paused ? `${state}, monitoring is paused` : state;
}

/** Includes paused stacks and ones whose settings filter the alert out, because they still run the tool. */
export function AffectedStacks({ alert, toolName }: { alert: Alert; toolName: string }) {
  const stacks = useStacks();
  const affected = stacks?.filter((stack) => stack.toolIds.includes(alert.toolId));

  return (
    <Panel>
      <div className="px-5 pt-5 pb-4">
        <h2 className="text-sm font-medium">
          Affected stacks {affected && <span className="text-ink-3 tabular-nums">{affected.length}</span>}
        </h2>
        {affected && affected.length > 0 && (
          <p className="mt-1 text-[13px] text-ink-3">
            Stacks that use {toolName}. Stackpager doesn&apos;t know which version you run, so check that yourself.
          </p>
        )}
      </div>
      {!affected ? (
        <div className="h-16" />
      ) : affected.length === 0 ? (
        <div className="border-t border-line px-5 py-8 text-center text-sm text-ink-2">
          <p>None of your stacks use {toolName}.</p>
          <Link href={`/stacks/new?tools=${alert.toolId}`} className={buttonClass("secondary", "sm", "mt-4")}>
            Create a stack with {toolName}
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {affected.map((stack) => {
            const handled = stack.handled.includes(alert.id);
            return (
              <li key={stack.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
                <div className="min-w-0 text-sm">
                  <Link
                    href={`/stacks/${stack.id}`}
                    className="font-medium break-words underline-offset-4 hover:underline"
                  >
                    {stack.name}
                  </Link>
                  <p className="mt-0.5 text-[13px] text-ink-3">{describe(stack, alert)}</p>
                </div>
                {passesRules(alert, stack.rules) ? (
                  <button
                    type="button"
                    aria-label={`${handled ? "Reopen" : "Mark handled"} in ${stack.name}`}
                    className={buttonClass(handled ? "ghost" : "secondary", "sm")}
                    onClick={() => setHandled(stack.id, alert.id, !handled)}
                  >
                    {!handled && <Check className="size-4" aria-hidden="true" />}
                    {handled ? "Reopen" : "Mark handled"}
                  </button>
                ) : (
                  <Link
                    href={`/stacks/${stack.id}/edit?step=alerts`}
                    aria-label={`Change alert settings for ${stack.name}`}
                    className={buttonClass("ghost", "sm")}
                  >
                    Change settings
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
