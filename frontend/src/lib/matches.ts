"use client";

import { useEffect, useState } from "react";
import type { Alert } from "./alerts";
import { toMatchInput, type Stack, type StackSummary } from "./stacks";

// Asks the API which alerts apply to your stacks. The browser only talks to this
// app, which passes the question on (see app/api/match).

const MINUTE = 60_000;

export type SourceStatus = {
  ok: boolean;
  sources: { name: string; label: string; succeeded: string | null; late: boolean; error: string | null }[];
};
export type Summary = { stacks: Record<string, StackSummary>; latest: Alert[]; status: SourceStatus };
export type View = "open" | "vulnerabilities" | "news" | "all";
export type StackAlert = Alert & { stacks: string[]; open: boolean };
export type AlertList = { counts: Record<View, number>; alerts: StackAlert[] };
export type Explanation = {
  stacks: {
    id: string;
    alerted: boolean;
    tools: {
      id: string;
      version: string;
      /** Whether the version is affected. */
      answer: "yes" | "no" | "unknown";
      action: string;
      /** Why the stack isn't alerted. Null if it is. */
      reason: "severity" | "unrated" | "news" | "version" | "old" | null;
    }[];
  }[];
};

/** Answers that were just given, so components with the same question share one request. */
const recent = new Map<string, { at: number; answer: Promise<unknown> }>();

function ask(question: string, body: string, maxAge: number): Promise<unknown> {
  const key = `${question} ${body}`;
  const known = recent.get(key);
  if (known && Date.now() - known.at < maxAge) return known.answer;
  const answer = fetch(`/api/match/${question}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  }).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<unknown>;
  });
  if (recent.size >= 50) recent.clear();
  recent.set(key, { at: Date.now(), answer });
  answer.catch(() => recent.delete(key));
  return answer;
}

export type Result<T> = {
  /** Null until the first answer. While a newer one loads, this is the previous one. */
  data: T | null;
  failed: boolean;
  retry: () => void;
};

/** Asks again every few minutes, and when you come back to the page. Null asks nothing. */
function useMatch<T>(question: string, input: object | null): Result<T> {
  const body = input && JSON.stringify(input);
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!body) return;
    let current = true;
    const load = (maxAge: number) =>
      ask(question, body, maxAge).then(
        (data) => current && setState({ data: data as T, failed: false }),
        () => current && setState(({ data }) => ({ data, failed: true })),
      );
    const onReturn = () => document.visibilityState === "visible" && load(MINUTE);
    load(5_000);
    const timer = setInterval(onReturn, 5 * MINUTE);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [question, body, attempt]);

  return { ...state, retry: () => setAttempt((count) => count + 1) };
}

/** Status and history of each stack. Null while stacks are still loading. */
export function useSummary(stacks: Stack[] | null) {
  return useMatch<Summary>("summary", stacks && { stacks: stacks.map(toMatchInput) });
}

export function useAlerts(stacks: Stack[] | null, view: View, limit: number) {
  return useMatch<AlertList>("alerts", stacks && { stacks: stacks.map(toMatchInput), view, limit });
}

/** What one alert means for each stack. */
export function useExplanation(stacks: Stack[] | null, alertId: string) {
  return useMatch<Explanation>("alert", stacks && { stacks: stacks.map(toMatchInput), alert: alertId });
}
