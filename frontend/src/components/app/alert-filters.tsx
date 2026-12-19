"use client";

import { ChevronDown, X } from "lucide-react";
import { categories } from "@/lib/catalog";
import {
  alertTypes,
  isFiltered,
  noFilters,
  periods,
  ratings,
  sorts,
  statuses,
  type AlertType,
  type Filters,
  type Rating,
  type Sort,
  type Status,
} from "@/lib/filters";
import type { AlertCounts } from "@/lib/matches";
import { statusLabels, statusStyles } from "../status";
import { ToolIcon } from "../tool-icon";
import { filterControl, FilterMenu } from "./filter-menu";

type SelectProps = {
  label: string;
  /** Shows the label in front of the value. */
  labelled?: boolean;
  value: string;
  options: Record<string, string>;
  active: boolean;
  onChange: (value: string) => void;
};

/** The real select is invisible and covers the whole box, so all of it can be clicked and is outlined in focus. */
function Select({ label, labelled, value, options, active, onChange }: SelectProps) {
  return (
    <span
      data-active={active}
      className={`${filterControl} relative inline-flex items-center gap-1.5 pr-2 pl-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink`}
    >
      {labelled && <span aria-hidden="true">{label}</span>}
      <span aria-hidden="true" className={active ? "font-medium" : ""}>
        {options[value]}
      </span>
      <ChevronDown className="size-3.5 text-ink-3" aria-hidden="true" />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute -top-px -left-px h-[calc(100%+2px)] w-[calc(100%+2px)] appearance-none opacity-0"
      >
        {/* Numbers as keys would come first, so the empty one is put back on top. */}
        {Object.entries(options)
          .sort(([a], [b]) => Number(a !== "") - Number(b !== ""))
          .map(([key, text]) => (
            // Windows draws the list in the select's own colors.
            <option key={key} value={key} className="bg-raised text-ink">
              {text}
            </option>
          ))}
      </select>
    </span>
  );
}

type Props = {
  title?: string;
  filters: Filters;
  counts: AlertCounts;
  onChange: (changes: Partial<Filters>) => void;
};

export function AlertFilters({ title, filters, counts, onChange }: Props) {
  const typeOptions = (Object.keys(alertTypes) as AlertType[]).map((value) => ({
    value,
    label: alertTypes[value].label,
    count: alertTypes[value].kinds.reduce((total, kind) => total + counts.kinds[kind], 0),
  }));
  const severityOptions = ratings.map((value) => {
    const Icon = statusStyles[value].icon;
    return {
      value,
      label: statusLabels[value],
      count: counts.severities[value],
      icon: <Icon className={`size-4 ${statusStyles[value].text}`} aria-hidden="true" />,
    };
  });
  // The tools in your stacks, and any that the address asks for, so those can be turned off again.
  const toolGroups = categories.flatMap(({ name, tools }) => {
    const options = tools
      .filter(({ id }) => id in counts.tools || filters.tools.includes(id))
      .map((tool) => ({
        value: tool.id,
        label: tool.name,
        count: counts.tools[tool.id] ?? 0,
        icon: <ToolIcon tool={tool} colored className="size-4 shrink-0" />,
      }));
    return options.length > 0 ? [{ title: name, options }] : [];
  });

  return (
    <div className="space-y-3 border-b border-line px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {title && <h2 className="text-sm font-medium">{title}</h2>}
        <div className="mr-auto flex gap-1" role="group" aria-label="Status">
          {(Object.keys(statuses) as Status[]).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={filters.status === status}
              onClick={() => onChange({ status })}
              className={`h-8 rounded-lg px-3 text-sm transition-colors ${
                filters.status === status ? "bg-raised font-medium text-ink" : "text-ink-2 hover:text-ink"
              }`}
            >
              {statuses[status]}{" "}
              <span className="text-ink-3 tabular-nums">{counts.status[status].toLocaleString("en-US")}</span>
            </button>
          ))}
        </div>
        <Select
          label="Sort"
          value={filters.sort}
          options={sorts}
          active={filters.sort !== noFilters.sort}
          onChange={(sort) => onChange({ sort: sort as Sort })}
        />
      </div>
      {/* The menus are placed within this row, so they fit on a phone. */}
      <div className="relative flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <FilterMenu
          label="Type"
          groups={[{ options: typeOptions }]}
          selected={filters.types}
          onChange={(types) => onChange({ types: types as AlertType[] })}
        />
        <FilterMenu
          label="Severity"
          groups={[{ options: severityOptions }]}
          selected={filters.severities}
          onChange={(severities) => onChange({ severities: severities as Rating[] })}
        />
        <FilterMenu
          label="Tool"
          groups={toolGroups}
          selected={filters.tools}
          onChange={(tools) => onChange({ tools })}
        />
        <Select
          label="Reported"
          labelled
          value={filters.reported}
          options={periods}
          active={filters.reported !== ""}
          onChange={(reported) => onChange({ reported })}
        />
        {isFiltered(filters) && (
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1 px-2 text-[13px] text-ink-2 hover:text-ink"
            onClick={() => onChange({ types: [], severities: [], tools: [], reported: "" })}
          >
            <X className="size-3.5" aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
