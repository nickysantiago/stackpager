"use client";

import { TriangleAlert } from "lucide-react";
import { formatDate } from "@/lib/alerts";
import { useSummary } from "@/lib/matches";
import { useStacks } from "@/lib/stack-store";
import { listNames } from "@/lib/text";

/** Says so when alerts may be missing, because otherwise "all clear" could just mean nobody is looking. */
export function DataStatus() {
  const { data, failed } = useSummary(useStacks());
  const late = data?.status.sources.filter((source) => source.late) ?? [];
  const neverWorked = late.filter(({ succeeded }) => !succeeded);

  let warning = "";
  if (failed) {
    warning = "Can't reach the alert service.";
  } else if (neverWorked.some(({ error }) => !error)) {
    warning = "Still collecting the past year of alerts. This takes a few minutes the first time.";
  } else if (late.length > 0) {
    const oldest = late.map(({ succeeded }) => succeeded).sort((a, b) => (a ?? "").localeCompare(b ?? ""))[0];
    warning = `Alerts may be missing. No updates from ${listNames(late.map(({ label }) => label))}${oldest ? ` since ${formatDate(oldest)}` : " yet"}.`;
  }

  return (
    <p className="text-[13px] text-ink-3" role="status">
      {warning ? (
        <span className="inline-flex items-center gap-1.5 text-high">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {warning}
        </span>
      ) : (
        "Preview: alerts are real, but no emails are sent yet."
      )}
    </p>
  );
}
