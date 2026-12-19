import { cache } from "react";
import type { AlertDetail } from "./alerts";

// For code that runs on the server only. The API isn't reachable from browsers.

export const apiUrl = process.env.API_URL ?? "http://localhost:4000";

async function get<T>(path: string): Promise<T | null> {
  const response = await fetch(apiUrl + path, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`);
  return response.json() as Promise<T>;
}

/** Null if there's no such alert. Shared by the page and its title, so it's only fetched once. */
export const fetchAlert = cache((id: string) => get<AlertDetail>(`/alerts/${encodeURIComponent(id)}`));

export type RelatedAlert = Pick<AlertDetail, "id" | "kind" | "title" | "severity" | "cvss">;

/** The newest other alerts about a tool. */
export async function fetchRelated(toolId: string, except: string): Promise<RelatedAlert[]> {
  const list = await get<{ alerts: RelatedAlert[] }>(`/alerts?tools=${encodeURIComponent(toolId)}&limit=6`);
  return (list?.alerts ?? []).filter(({ id }) => id !== except).slice(0, 5);
}
