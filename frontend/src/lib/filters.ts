"use client";

import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { severities, type Alert, type Severity } from "./alerts";
import { getTool } from "./catalog";

// How a list of alerts is filtered and sorted. It's kept in the address, so
// going back from an alert returns to the same list, and a list can be shared.

export type Status = "open" | "handled" | "all";
export type AlertType = "vulnerability" | "end-of-life" | "announcement";
export type Rating = Severity | "unrated";
export type Sort = "newest" | "oldest" | "severity";

export const statuses: Record<Status, string> = { open: "Open", handled: "Handled", all: "All" };

export const alertTypes: Record<AlertType, { label: string; kinds: Alert["kind"][] }> = {
  vulnerability: { label: "Vulnerability", kinds: ["vulnerability"] },
  "end-of-life": { label: "End of life", kinds: ["end-of-life"] },
  announcement: { label: "Announcement", kinds: ["release", "incident"] },
};

export const ratings: Rating[] = [...severities, "unrated"];

/** By number of days. An empty value stands for any time. */
export const periods: Record<string, string> = {
  "": "Any time",
  "7": "Last 7 days",
  "30": "Last month",
  "90": "Last 3 months",
  "365": "Last year",
};

export const sorts: Record<Sort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  severity: "Most severe first",
};

/** For types, severities and tools, an empty list means there's no filter. */
export type Filters = {
  status: Status;
  types: AlertType[];
  severities: Rating[];
  tools: string[];
  /** A key of `periods`. */
  reported: string;
  sort: Sort;
};

export const noFilters: Filters = {
  status: "open",
  types: [],
  severities: [],
  tools: [],
  reported: "",
  sort: "newest",
};

/** Anything in the address that doesn't make sense is ignored. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  const one = <T extends string>(name: string, allowed: Record<T, unknown>, fallback: T) => {
    const value = params.get(name);
    return value !== null && Object.hasOwn(allowed, value) ? (value as T) : fallback;
  };
  const many = (name: string) => [...new Set(params.get(name)?.split(","))];
  return {
    status: one("status", statuses, noFilters.status),
    types: many("type").filter((type) => Object.hasOwn(alertTypes, type)) as AlertType[],
    severities: many("severity").filter((rating) => ratings.includes(rating as Rating)) as Rating[],
    tools: many("tool").filter((id) => getTool(id)),
    reported: one("reported", periods, noFilters.reported),
    sort: one("sort", sorts, noFilters.sort),
  };
}

/** Puts the filters into an address, next to whatever else is in it. */
export function writeFilters(params: URLSearchParams, filters: Filters) {
  const next = new URLSearchParams(params);
  const values: Record<string, string> = {
    status: filters.status === noFilters.status ? "" : filters.status,
    type: filters.types.join(),
    severity: filters.severities.join(),
    tool: filters.tools.join(),
    reported: filters.reported,
    sort: filters.sort === noFilters.sort ? "" : filters.sort,
  };
  // Removed and added again, so the same filters always give the same address.
  for (const name of Object.keys(values)) next.delete(name);
  for (const [name, value] of Object.entries(values)) if (value) next.set(name, value);
  // Commas are fine in an address, and easier to read than %2C.
  return next.toString().replaceAll("%2C", ",");
}

/** Status and order aren't counted, because they're always set to something. */
export const isFiltered = ({ types, severities, tools, reported }: Filters) =>
  types.length + severities.length + tools.length > 0 || reported !== "";

/** What the API needs to apply the filters. */
export function toQuery({ status, types, severities, tools, reported, sort }: Filters) {
  return {
    status,
    kinds: types.flatMap((type) => alertTypes[type].kinds),
    severities,
    tools,
    since: reported && new Date(Date.now() - Number(reported) * 86_400_000).toISOString().slice(0, 10),
    sort,
  };
}

export function useFilters(): [Filters, (changes: Partial<Filters>) => void] {
  const address = useSearchParams().toString();
  // Next.js takes a moment to pass on a new address. Until then this has what was
  // picked, or a checkbox would jump back for an instant.
  const [latest, setLatest] = useState({ address, query: address });
  if (latest.address !== address) setLatest({ address, query: address });
  const filters = readFilters(new URLSearchParams(latest.query));

  function change(changes: Partial<Filters>) {
    // Read again, in case something else changed the address since this was drawn.
    const current = new URLSearchParams(window.location.search);
    const query = writeFilters(current, { ...readFilters(current), ...changes });
    // Replaced, so one step back leaves the list instead of undoing each filter.
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    setLatest({ address, query });
  }
  return [filters, change];
}

// The feed as it was last shown, for the link back to it from an alert.
let feedAddress = "/alerts";

export function rememberFeed(query: string) {
  feedAddress = query ? `/alerts?${query}` : "/alerts";
}

const nothingToWatch = () => () => {};

export function useFeedAddress() {
  return useSyncExternalStore(
    nothingToWatch,
    () => feedAddress,
    () => "/alerts",
  );
}
