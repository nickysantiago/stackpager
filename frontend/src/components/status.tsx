import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CirclePause,
  Info,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { severityLabels, type Severity } from "@/lib/alerts";
import type { StackStatus } from "@/lib/stacks";

export const statusStyles: Record<StackStatus, { text: string; bg: string; tint: string; icon: LucideIcon }> = {
  critical: { text: "text-critical", bg: "bg-critical", tint: "bg-critical/12", icon: OctagonAlert },
  high: { text: "text-high", bg: "bg-high", tint: "bg-high/12", icon: TriangleAlert },
  medium: { text: "text-medium", bg: "bg-medium", tint: "bg-medium/12", icon: CircleAlert },
  low: { text: "text-low", bg: "bg-low", tint: "bg-low/12", icon: Info },
  unrated: { text: "text-ink-2", bg: "bg-ink-3", tint: "bg-line", icon: CircleHelp },
  clear: { text: "text-clear", bg: "bg-clear", tint: "bg-clear/12", icon: CircleCheck },
  paused: { text: "text-ink-3", bg: "bg-ink-3", tint: "bg-ink-3/12", icon: CirclePause },
};

export const statusLabels: Record<StackStatus, string> = {
  ...severityLabels,
  unrated: "Not rated",
  clear: "All clear",
  paused: "Paused",
};

export function SeverityBadge({ severity, cvss }: { severity: Severity | null; cvss: number | null }) {
  const style = statusStyles[severity ?? "unrated"];
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium ${style.tint} ${style.text}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {statusLabels[severity ?? "unrated"]}
      {cvss !== null && (
        <span className="tabular-nums" title="CVSS score">
          {cvss.toFixed(1)}
        </span>
      )}
    </span>
  );
}

/** The pulsing dot used in lists. Pair it with text, since color alone is not enough. Gray while the status isn't known. */
export function StatusDot({ status, className = "size-2.5" }: { status: StackStatus | null; className?: string }) {
  const { bg } = statusStyles[status ?? "paused"];
  const pulses = status !== null && status !== "paused" && status !== "clear";
  return (
    <span className={`relative inline-flex shrink-0 ${className}`} aria-hidden="true">
      {pulses && <span className={`absolute inset-0 animate-ping-soft rounded-full ${bg}`} />}
      <span className={`relative size-full rounded-full ${bg}`} />
    </span>
  );
}
