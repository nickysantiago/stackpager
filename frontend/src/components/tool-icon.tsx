import { Database, Fingerprint, SquareTerminal, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import type { GlyphName, Tool } from "@/lib/catalog";
import { techIcons, type TechIcon } from "@/lib/tech-icons";

const glyphs: Record<GlyphName, LucideIcon> = {
  cognito: UserRoundCheck,
  entra: Fingerprint,
  openssh: SquareTerminal,
  sqlserver: Database,
};

type Props = {
  tool: Tool;
  className?: string;
  /** Use the brand color instead of inheriting the text color. */
  colored?: boolean;
};

export function ToolIcon({ tool, className = "size-5", colored = false }: Props) {
  if (tool.icon in glyphs) {
    const Glyph = glyphs[tool.icon as GlyphName];
    return <Glyph className={className} aria-hidden="true" />;
  }
  const icon: TechIcon = techIcons[tool.icon as keyof typeof techIcons];
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} transition-colors ${colored ? "text-(--brand) light:text-(--brand-light)" : ""}`}
      style={colored ? ({ "--brand": icon.color, "--brand-light": icon.light } as CSSProperties) : undefined}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={icon.path} />
    </svg>
  );
}

/** A compact row of logos with the overflow counted at the end. */
export function ToolIconRow({ tools, max = 6 }: { tools: Tool[]; max?: number }) {
  const shown = tools.length > max + 1 ? tools.slice(0, max) : tools;
  const hidden = tools.length - shown.length;
  return (
    <div className="flex items-center gap-2 text-ink-3">
      <span className="sr-only">{tools.map((tool) => tool.name).join(", ")}</span>
      {shown.map((tool) => (
        <span key={tool.id} title={tool.name} aria-hidden="true">
          <ToolIcon tool={tool} className="size-4" />
        </span>
      ))}
      {hidden > 0 && (
        <span className="text-xs tabular-nums" aria-hidden="true">
          +{hidden}
        </span>
      )}
    </div>
  );
}
