"use client";

import { useEffect, useState } from "react";
import type { Alert } from "./alerts";
import type { Rating, Status, toQuery } from "./filters";
import { toMatchInput, type Stack, type StackSummary } from "./stacks";

// Asks the API which alerts apply to your stacks. The browser only talks to this
// app, which passes the question on (see app/api/match).

const MINUTE = 60_000;

export type SourceStatus = {
  ok: boolean;
  sources: { name: string; label: string; succeeded: string | null; late: boolean; error: string | null }[];
};
export type Summary = { stacks: Record<string, StackSummary>; latest: Alert[]; status: SourceStatus };
/** How many alerts each choice of a filter would give, with the other filters as they are. */
export type AlertCounts = {
  status: Record<Status, number>;
  kinds: Record<Alert["kind"], number>;
  severities: Record<Rating, number>;
  /** For every tool in the stacks. */
  tools: Record<string, number>;
};
export type StackAlert = Alert & { stacks: string[]; open: boolean };
export type AlertMatches = { counts: AlertCounts; alerts: StackAlert[] };
type Query = ReturnType<typeof toQuery>;
type AlertQuestion = Partial<Query> & { stacks: object[]; limit: number };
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
      reason: "severity" | "unrated" | "news" | "version" | "before" | "old" | null;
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

export type Result<T, Input> = {
  /** Null until the first answer. While a newer one loads, this is the previous one. */
  data: T | null;
  /** The question that `data` answers. */
  asked: Input | null;
  /** Whether `data` is missing, or answers an earlier question. */
  loading: boolean;
  failed: boolean;
  retry: () => void;
};

/** Asks again every few minutes, and when you come back to the page. Null asks nothing. */
function useMatch<T, Input extends object>(question: string, input: Input | null): Result<T, Input> {
  const body = input && JSON.stringify(input);
  const [answer, setAnswer] = useState<{ body: string; asked: Input; data: T } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!body) return;
    let current = true;
    const load = (maxAge: number) =>
      ask(question, body, maxAge).then(
        (data) => {
          if (!current) return;
          setAnswer({ body, asked: JSON.parse(body), data: data as T });
          setFailed(false);
        },
        () => current && setFailed(true),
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

  return {
    data: answer?.data ?? null,
    asked: answer?.asked ?? null,
    loading: body !== (answer?.body ?? null),
    failed,
    retry: () => setAttempt((count) => count + 1),
  };
}

/** Status and history of each stack. Null while stacks are still loading. */
export function useSummary(stacks: Stack[] | null) {
  return useMatch<Summary, object>("summary", stacks && { stacks: stacks.map(toMatchInput) });
}

/** The alerts of one or more stacks. Without a query, it's the open ones, newest first. */
export function useAlerts(stacks: Stack[], query: Partial<Query>, limit: number) {
  return useMatch<AlertMatches, AlertQuestion>("alerts", {
    stacks: stacks.map(toMatchInput),
    ...query,
    limit,
  });
}

/** What one alert means for each stack. */
export function useExplanation(stacks: Stack[] | null, alertId: string) {
  return useMatch<Explanation, object>("alert", stacks && { stacks: stacks.map(toMatchInput), alert: alertId });
}
