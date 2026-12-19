"use client";

import { Check, Search } from "lucide-react";
import { useState } from "react";
import { categories, searchCatalog, type Tool } from "@/lib/catalog";
import { VERSION_MAX_LENGTH, versionFieldId, versionHint, versionProblem } from "@/lib/versions";
import { buttonClass } from "../button";
import { ToolIcon } from "../tool-icon";

function VersionField({ tool, value, onChange }: { tool: Tool; value: string; onChange: (version: string) => void }) {
  const id = versionFieldId(tool.id);
  const noteId = `${id}-note`;
  const problem = versionProblem(tool, value);
  const note = problem ?? versionHint(tool, value);
  return (
    <div className="px-3.5 pb-3">
      <input
        id={id}
        value={value}
        maxLength={VERSION_MAX_LENGTH}
        autoComplete="off"
        aria-label={`${tool.name} version`}
        aria-invalid={problem !== null}
        aria-describedby={note ? noteId : undefined}
        placeholder={`Version, such as ${tool.version}`}
        onChange={(event) => onChange(event.target.value)}
        className={`h-9 w-full rounded-lg border bg-canvas px-2.5 text-sm placeholder:text-ink-3 light:bg-surface ${problem ? "border-critical" : "border-line-strong"}`}
      />
      {note && (
        <p id={noteId} className={`mt-1.5 text-[13px] leading-snug ${problem ? "text-critical" : "text-ink-3"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

type TileProps = {
  tool: Tool;
  checked: boolean;
  version: string;
  onToggle: () => void;
  onVersionChange: (version: string) => void;
};

function ToolTile({ tool, checked, version, onToggle, onVersionChange }: TileProps) {
  return (
    <div
      className={`rounded-xl border transition-colors ${
        checked
          ? "border-ink-2 bg-raised text-ink"
          : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
      }`}
    >
      <label className="relative flex min-h-16 items-center gap-3 rounded-xl px-3.5 py-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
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
      {checked && tool.version && <VersionField tool={tool} value={version} onChange={onVersionChange} />}
      {checked && tool.coverage && (
        <p className="px-3.5 pb-3 text-[13px] leading-snug text-ink-3">
          {tool.coverage === "none"
            ? "Not watched yet, so it won't bring any alerts."
            : "Only some vulnerabilities are collected so far."}
        </p>
      )}
    </div>
  );
}

type PickerProps = {
  selected: string[];
  versions: Record<string, string>;
  onToggle: (id: string) => void;
  onVersionChange: (id: string, version: string) => void;
};

export function ToolPicker({ selected, versions, onToggle, onVersionChange }: PickerProps) {
  const [query, setQuery] = useState("");
  const results = searchCatalog(query);

  return (
    <div className="min-w-0">
      <h2 className="text-[15px] font-medium">Tools</h2>
      <p className="mt-1 max-w-[60ch] text-sm text-ink-2">
        Pick everything you run. Choose as many as you like from each category, and skip the ones that don&apos;t apply.
        Add the version if you know it, and you&apos;ll only hear about what affects it.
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
              <div className="grid grid-cols-1 items-start gap-2.5 min-[420px]:grid-cols-2 md:grid-cols-3">
                {category.tools.map((tool) => (
                  <ToolTile
                    key={tool.id}
                    tool={tool}
                    checked={selected.includes(tool.id)}
                    version={versions[tool.id] ?? ""}
                    onToggle={() => onToggle(tool.id)}
                    onVersionChange={(version) => onVersionChange(tool.id, version)}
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
