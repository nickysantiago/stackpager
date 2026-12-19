"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type FilterOption = { value: string; label: string; count: number; icon?: ReactNode };
export type FilterGroup = { title?: string; options: FilterOption[] };

type Props = {
  label: string;
  groups: FilterGroup[];
  selected: string[];
  onChange: (selected: string[]) => void;
};

/** Shared by the menus and the native selects next to them. */
export const filterControl =
  "h-8 rounded-lg border text-[13px] transition-colors hover:border-ink-3 " +
  "data-[active=false]:border-line-strong data-[active=false]:text-ink-2 " +
  "data-[active=true]:border-ink-2 data-[active=true]:bg-raised data-[active=true]:text-ink";

const GAP = 6;

/** A button that opens a list of checkboxes. Its closest positioned parent decides how wide the list can get. */
export function FilterMenu({ label, groups, selected, onChange }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // Below the button, but never past the right edge. Runs on every update,
  // because picking something can make the button wider or move it to a new line.
  useLayoutEffect(() => {
    const [anchor, box] = [button.current, menu.current];
    const area = box?.offsetParent;
    if (!anchor || !box || !area) return;
    box.style.left = `${Math.max(0, Math.min(anchor.offsetLeft, area.clientWidth - box.offsetWidth))}px`;
    box.style.top = `${anchor.offsetTop + anchor.offsetHeight + GAP}px`;
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const names = groups
    .flatMap(({ options }) => options)
    .filter(({ value }) => selected.includes(value))
    .map((option) => option.label);

  return (
    <div
      ref={root}
      onBlur={(event) => {
        // Tabbing out of the list closes it. A click on its empty space has no target, and doesn't.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-active={selected.length > 0}
        className={`${filterControl} inline-flex items-center gap-1.5 pr-2 pl-3`}
        onClick={() => setOpen(!open)}
      >
        {label}
        {names.length > 0 && (
          <span className="max-w-40 truncate font-medium">
            {names[0]}
            {names.length > 1 && ` +${names.length - 1}`}
          </span>
        )}
        <ChevronDown className="size-3.5 text-ink-3" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="group"
          aria-label={label}
          tabIndex={-1}
          className="absolute z-30 max-h-96 w-64 max-w-full overflow-y-auto rounded-xl border border-line-strong bg-raised p-1.5 shadow-xl shadow-black/40 outline-none light:shadow-black/10"
        >
          {groups.map(({ title, options }, index) => (
            <div key={title ?? index}>
              {title && <p className="px-2.5 pt-2.5 pb-1 text-xs text-ink-3">{title}</p>}
              {options.map(({ value, label: name, count, icon }) => (
                <label
                  key={value}
                  className="flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm hover:bg-line/60 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ink"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-ink outline-none"
                    checked={selected.includes(value)}
                    onChange={() =>
                      onChange(
                        selected.includes(value) ? selected.filter((entry) => entry !== value) : [...selected, value],
                      )
                    }
                  />
                  {icon}
                  <span
                    className={`min-w-0 flex-1 break-words ${count || selected.includes(value) ? "" : "text-ink-3"}`}
                  >
                    {name}
                  </span>
                  <span className="text-[13px] text-ink-3 tabular-nums">{count.toLocaleString("en-US")}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
