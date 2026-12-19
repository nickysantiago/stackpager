"use client";

import { useSyncExternalStore } from "react";
import { sampleStacks, type Stack } from "./stacks";

// Stacks live in localStorage until there is an API. Everything that touches
// storage is in this file, so swapping it out should not affect the UI.

const STORAGE_KEY = "stackpager.stacks.v1";
let cache: Stack[] | null = null;
const listeners = new Set<() => void>();

function load(): Stack[] {
  if (cache) return cache;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    cache = Array.isArray(saved) ? (saved as Stack[]) : sampleStacks;
  } catch {
    cache = sampleStacks;
  }
  return cache;
}

function save(next: Stack[]) {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked. The change still applies until reload.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cache = null;
    notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

/** Returns null during server rendering and hydration, before storage is readable. */
export function useStacks(): Stack[] | null {
  return useSyncExternalStore(subscribe, load, () => null);
}

/** The parts of a stack people fill in themselves. */
export type StackInput = Pick<Stack, "name" | "toolIds" | "rules">;

/** Ids that would collide with a page under /stacks. */
const reservedIds = ["new"];

export function createStack(input: StackInput): Stack {
  const stacks = load();
  const base =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "stack";
  let id = base;
  const taken = (candidate: string) =>
    reservedIds.includes(candidate) || stacks.some((stack) => stack.id === candidate);
  for (let n = 2; taken(id); n++) id = `${base}-${n}`;

  const stack: Stack = { ...input, id, paused: false, handled: [] };
  save([stack, ...stacks]);
  return stack;
}

/** Keeps the id, so links to the stack survive a rename. */
export function updateStack(id: string, input: StackInput) {
  save(load().map((stack) => (stack.id === id ? { ...stack, ...input } : stack)));
}

export function setPaused(id: string, paused: boolean) {
  save(load().map((stack) => (stack.id === id ? { ...stack, paused } : stack)));
}

export function setHandled(id: string, alertId: string, handled: boolean) {
  save(
    load().map((stack) => {
      if (stack.id !== id) return stack;
      const rest = stack.handled.filter((entry) => entry !== alertId);
      return { ...stack, handled: handled ? [...rest, alertId] : rest };
    }),
  );
}

export function deleteStack(id: string) {
  save(load().filter((stack) => stack.id !== id));
}
