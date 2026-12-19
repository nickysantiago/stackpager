"use client";

import { Check, Search } from "lucide-react";
import { useState } from "react";
import { categories, searchCatalog, type Tool } from "@/lib/catalog";
import { buttonClass } from "../button";
import { ToolIcon } from "../tool-icon";

function ToolTile({ tool, checked, onToggle }: { tool: Tool; checked: boolean; onToggle: () => void }) {
  return (
    <label
      className={`relative flex min-h-16 items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${
        checked ? "border-ink-2 bg-raised text-ink" : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
      }`}
    >
      <input type="checkbox" className="sr-only" checked={checked} onChange={onToggle} />
      <ToolIcon tool={tool} colored={checked} className="size-6 shrink-0" />
      <span className="min-w-0 flex-1 text-sm leading-tight">
        <span className="block font-medium">{tool.name}</span>
        {tool.detail && <span className="mt-0.5 block text-[13px] text-ink-3">{tool.detail}</span>}
      </span>
      <span
        className={`grid size-4.5 shrink-0 place-items-center rounded-[5px] border ${
          checked ? "border-ink bg-ink text-canvas" : "border-line-strong"
        }`}
        aria-hidden="true"
      >
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </label>
  );
}

export function ToolPicker({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const results = searchCatalog(query);

  return (
    <div className="min-w-0">
      <h2 className="text-[15px] font-medium">Tools</h2>
      <p className="mt-1 max-w-[60ch] text-sm text-ink-2">
        Pick everything you run. Choose as many as you like from each category, and skip the ones that don&apos;t apply.
      </p>

      <div className="sticky top-[57px] z-20 -mx-1 mt-4 space-y-3 bg-canvas px-1 py-3 lg:top-0">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3.5 size-4 text-ink-3" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by tool or language"
            aria-label="Search tools"
            className="h-10 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-10 text-sm placeholder:text-ink-3"
          />
        </div>
        <nav aria-label="Categories" className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
          {categories.map((category) => {
            const count = category.tools.filter((tool) => selected.includes(tool.id)).length;
            return (
              <a
                key={category.id}
                href={`#${category.id}`}
                onClick={() => setQuery("")}
                className="flex h-8 shrink-0 items-center gap-2 rounded-lg px-2.5 text-[13px] text-ink-2 transition-colors hover:bg-raised hover:text-ink"
              >
                {category.name}
                {count > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-medium text-canvas tabular-nums">
                    {count}
                  </span>
                )}
              </a>
            );
          })}
        </nav>
      </div>

      {results.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-line-strong px-6 py-14 text-center">
          <p className="text-sm break-words text-ink-2">No tools match &ldquo;{query.trim()}&rdquo;.</p>
          <button type="button" className={buttonClass("secondary", "sm", "mt-4")} onClick={() => setQuery("")}>
            Clear search
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-9">
          {results.map((category) => (
            <fieldset key={category.id} id={category.id}>
              <legend className="mb-3 text-sm font-medium">{category.name}</legend>
              <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 md:grid-cols-3">
                {category.tools.map((tool) => (
                  <ToolTile
                    key={tool.id}
                    tool={tool}
                    checked={selected.includes(tool.id)}
                    onToggle={() => onToggle(tool.id)}
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
