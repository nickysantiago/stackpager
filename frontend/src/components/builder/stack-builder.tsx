"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { resolveTools } from "@/lib/catalog";
import { createStack, updateStack } from "@/lib/stack-store";
import { defaultRules, type AlertRules, type Stack } from "@/lib/stacks";
import { versionFieldId, versionProblem } from "@/lib/versions";
import { PageHeader } from "../app/panel";
import { buttonClass } from "../button";
import { AlertSettings } from "./alert-settings";
import { EmailPreview } from "./email-preview";
import { SelectionSummary } from "./selection-summary";
import { StackNameField } from "./stack-name-field";
import { StepNav, type StepId } from "./step-nav";
import { ToolPicker } from "./tool-picker";

type Props = {
  /** The stack to edit. Leave it out to create a new one. */
  stack?: Stack;
  /** Tools picked from the start when creating. */
  initialToolIds?: string[];
};

/**
 * The form behind both "Create stack" and "Edit stack". Creating walks through
 * the two steps in order. Editing can jump to either one and save from there.
 */
export function StackBuilder({ stack, initialToolIds = [] }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [toolIds, setToolIds] = useState<string[]>(stack?.toolIds ?? initialToolIds);
  const [nameInput, setNameInput] = useState(stack?.name ?? "");
  const [rules, setRules] = useState<AlertRules>(stack?.rules ?? defaultRules);
  const [versions, setVersions] = useState<Record<string, string>>(stack?.versions ?? {});
  const [error, setError] = useState("");
  const [needsEmail, setNeedsEmail] = useState(false);

  const tools = resolveTools(toolIds);
  const suggestedName = tools
    .slice(0, 3)
    .map((tool) => tool.name)
    .join(" + ");
  const name = nameInput.trim() || suggestedName;

  // The step lives in the URL so the browser's back button returns to the picker.
  const step: StepId = searchParams.get("step") === "alerts" && tools.length > 0 ? "alerts" : "tools";

  function goTo(next: StepId) {
    if (next === step) return;
    if (next === "alerts" && !checkTools()) return;
    window.history.pushState(null, "", next === "alerts" ? "?step=alerts" : pathname);
    window.scrollTo(0, 0);
  }

  /** Says what's wrong with the first step, if anything. */
  function checkTools() {
    const unreadable = tools.find((tool) => versionProblem(tool, versions[tool.id] ?? ""));
    setError(
      tools.length === 0 ? "Pick at least one tool." : unreadable ? `Check the version of ${unreadable.name}.` : "",
    );
    if (unreadable) document.getElementById(versionFieldId(unreadable.id))?.focus();
    return tools.length > 0 && !unreadable;
  }

  function changeVersion(id: string, version: string) {
    setError("");
    setVersions((current) => ({ ...current, [id]: version }));
  }

  function toggleTool(id: string) {
    setError("");
    setToolIds((ids) => (ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]));
  }

  function changeRules(next: AlertRules) {
    setNeedsEmail(false);
    setRules(next);
  }

  function submit(finalRules: AlertRules) {
    const entered = tools.flatMap(({ id, version }) =>
      version && versions[id]?.trim() ? [[id, versions[id].trim()]] : [],
    );
    const input = {
      name,
      toolIds: tools.map((tool) => tool.id),
      versions: Object.fromEntries(entered),
      rules: finalRules,
    };
    if (stack) {
      updateStack(stack.id, input);
      // Replace, so going back from the saved stack doesn't reopen the form.
      router.replace(`/stacks/${stack.id}?saved=1`);
    } else {
      router.push(`/stacks/${createStack(input).id}?created=1`);
    }
  }

  /** Saving from the tools step skips the alert form, so check what that form would. */
  function saveFromTools() {
    if (!checkTools()) return;
    if (rules.emails.length === 0) {
      setNeedsEmail(true);
      goTo("alerts");
    } else {
      submit(rules);
    }
  }

  const cancelLink = stack && (
    <Link href={`/stacks/${stack.id}`} className={buttonClass("ghost")}>
      Cancel
    </Link>
  );
  const toolsAction = stack ? (
    <button type="button" className={buttonClass()} onClick={saveFromTools}>
      Save changes
    </button>
  ) : (
    <button type="button" className={buttonClass()} onClick={() => goTo("alerts")}>
      Continue
      <ArrowRight className="size-4" aria-hidden="true" />
    </button>
  );

  return (
    <div className="space-y-6 pb-20 xl:pb-0">
      <PageHeader title={stack ? <span className="break-words">Edit {stack.name}</span> : "Create stack"}>
        <StepNav current={step} ordered={!stack} onSelect={goTo} />
      </PageHeader>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {step === "tools" ? (
          <>
            <div className="min-w-0 space-y-8">
              <StackNameField value={nameInput} suggestion={suggestedName} onChange={setNameInput} />
              <ToolPicker
                selected={toolIds}
                versions={versions}
                onToggle={toggleTool}
                onVersionChange={changeVersion}
              />
            </div>
            <div className="hidden xl:sticky xl:top-6 xl:block">
              <SelectionSummary
                tools={tools}
                versions={versions}
                error={error}
                onRemove={toggleTool}
                onClear={() => setToolIds([])}
              >
                {toolsAction}
                {cancelLink}
              </SelectionSummary>
            </div>
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-line bg-surface px-4 py-3 sm:px-8 lg:left-60 xl:hidden">
              <p className={`text-sm ${error ? "text-critical" : "text-ink-2"}`} role="status">
                {error || `${tools.length} ${tools.length === 1 ? "tool" : "tools"} picked`}
              </p>
              <div className="flex gap-1">
                {cancelLink}
                {toolsAction}
              </div>
            </div>
          </>
        ) : (
          <>
            <AlertSettings
              rules={rules}
              onRulesChange={changeRules}
              emailMissing={needsEmail}
              submitLabel={stack ? "Save changes" : "Create stack"}
              onSubmit={submit}
              secondaryAction={
                cancelLink ?? (
                  <button type="button" className={buttonClass("ghost")} onClick={() => goTo("tools")}>
                    Back
                  </button>
                )
              }
            />
            <div className="xl:sticky xl:top-6">
              <EmailPreview stackName={name} toolIds={toolIds} versions={versions} rules={rules} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
