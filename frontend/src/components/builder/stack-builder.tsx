"use client";

import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { resolveTools } from "@/lib/catalog";
import { createStack } from "@/lib/stack-store";
import { defaultRules, type AlertRules } from "@/lib/stacks";
import { PageHeader } from "../app/panel";
import { buttonClass } from "../button";
import { AlertSettings } from "./alert-settings";
import { EmailPreview } from "./email-preview";
import { SelectionSummary } from "./selection-summary";
import { StackNameField } from "./stack-name-field";
import { ToolPicker } from "./tool-picker";

const steps = [
  { id: "tools", label: "Name and tools" },
  { id: "alerts", label: "Set up alerts" },
] as const;

type StepId = (typeof steps)[number]["id"];

export function StackBuilder({ initialToolIds }: { initialToolIds: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [toolIds, setToolIds] = useState<string[]>(initialToolIds);
  const [nameInput, setNameInput] = useState("");
  const [rules, setRules] = useState<AlertRules>(defaultRules);
  const [needsTool, setNeedsTool] = useState(false);

  const tools = resolveTools(toolIds);
  const suggestedName = tools.slice(0, 3).map((tool) => tool.name).join(" + ");
  const name = nameInput.trim() || suggestedName;

  // The step lives in the URL so the browser's back button returns to the picker.
  const step: StepId = searchParams.get("step") === "alerts" && tools.length > 0 ? "alerts" : "tools";

  function goTo(next: StepId) {
    if (next === step) return;
    if (next === "alerts" && tools.length === 0) {
      setNeedsTool(true);
      return;
    }
    window.history.pushState(null, "", next === "alerts" ? "?step=alerts" : "/stacks/new");
    window.scrollTo(0, 0);
  }

  function toggleTool(id: string) {
    setNeedsTool(false);
    setToolIds((ids) => (ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]));
  }

  function create(finalRules: AlertRules) {
    const stack = createStack({ name, toolIds: tools.map((tool) => tool.id), rules: finalRules });
    router.push(`/stacks/${stack.id}?created=1`);
  }

  return (
    <div className="space-y-6 pb-20 xl:pb-0">
      <PageHeader title="Create stack">
        <ol className="flex items-center gap-2 text-sm">
          {steps.map(({ id, label }, index) => (
            <li key={id} className="flex items-center gap-2">
              {index > 0 && <span className="h-px w-5 bg-line-strong" aria-hidden="true" />}
              <button
                type="button"
                aria-current={step === id ? "step" : undefined}
                onClick={() => goTo(id)}
                className={`flex items-center gap-2 rounded-md py-1 ${
                  step === id ? "font-medium text-ink" : "text-ink-3 hover:text-ink-2"
                }`}
              >
                <span
                  className={`grid size-5 place-items-center rounded-full text-xs tabular-nums ${
                    step === id ? "bg-ink text-canvas" : "bg-line text-ink-2"
                  }`}
                >
                  {index + 1}
                </span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </PageHeader>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {step === "tools" ? (
          <>
            <div className="min-w-0 space-y-8">
              <StackNameField value={nameInput} suggestion={suggestedName} onChange={setNameInput} />
              <ToolPicker selected={toolIds} onToggle={toggleTool} />
            </div>
            <div className="hidden xl:sticky xl:top-6 xl:block">
              <SelectionSummary
                tools={tools}
                showError={needsTool}
                onRemove={toggleTool}
                onClear={() => setToolIds([])}
                onContinue={() => goTo("alerts")}
              />
            </div>
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-line bg-surface px-4 py-3 sm:px-8 lg:left-60 xl:hidden">
              <p className={`text-sm ${needsTool ? "text-critical" : "text-ink-2"}`} role="status">
                {needsTool
                  ? "Pick at least one tool to continue."
                  : `${tools.length} ${tools.length === 1 ? "tool" : "tools"} picked`}
              </p>
              <button type="button" className={buttonClass()} onClick={() => goTo("alerts")}>
                Continue
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <>
            <AlertSettings
              rules={rules}
              onRulesChange={setRules}
              onBack={() => goTo("tools")}
              onCreate={create}
            />
            <div className="xl:sticky xl:top-6">
              <EmailPreview stackName={name} toolIds={toolIds} rules={rules} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
