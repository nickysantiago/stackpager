import { X } from "lucide-react";
import type { ReactNode } from "react";
import { categories, type Tool } from "@/lib/catalog";
import { Panel } from "../app/panel";
import { ToolIcon } from "../tool-icon";

type Props = {
  tools: Tool[];
  versions: Record<string, string>;
  /** What has to be fixed before going on. */
  error: string;
  onRemove: (id: string) => void;
  onClear: () => void;
  /** Buttons under the list. */
  children: ReactNode;
};

export function SelectionSummary({ tools, versions, error, onRemove, onClear, children }: Props) {
  return (
    <Panel className="flex max-h-[calc(100dvh-3rem)] flex-col">
      <div className="flex items-center justify-between px-5 pt-5">
        <h2 className="text-sm font-medium">
          Your stack <span className="text-ink-3 tabular-nums">{tools.length}</span>
        </h2>
        {tools.length > 0 && (
          <button type="button" className="text-[13px] text-ink-2 hover:text-ink" onClick={onClear}>
            Clear all
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {tools.length === 0 ? (
          <p className="text-sm text-ink-3">The tools you pick will show up here.</p>
        ) : (
          <div className="space-y-4">
            {categories.map((category) => {
              const picked = category.tools.filter((tool) => tools.includes(tool));
              if (picked.length === 0) return null;
              return (
                <div key={category.id}>
                  <h3 className="text-[13px] text-ink-3">{category.name}</h3>
                  <ul className="mt-1">
                    {picked.map((tool) => (
                      <li key={tool.id} className="flex items-center gap-2.5 py-1 text-sm">
                        <ToolIcon tool={tool} colored className="size-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">
                          {tool.name} <span className="text-ink-3">{tool.version && versions[tool.id]}</span>
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${tool.name}`}
                          className="grid size-6 place-items-center rounded text-ink-3 hover:bg-raised hover:text-ink"
                          onClick={() => onRemove(tool.id)}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-line p-5">
        <div className="grid gap-2">{children}</div>
        {error && (
          <p role="alert" className="mt-3 text-center text-[13px] text-critical">
            {error}
          </p>
        )}
      </div>
    </Panel>
  );
}
