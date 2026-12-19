"use client";

import { createLocalStore } from "./local-store";
import {
  completeStack,
  daysAgo,
  NEW_STACK_DAYS,
  sampleStacks,
  startDates,
  type SavedStack,
  type Stack,
} from "./stacks";

// Stacks live in localStorage until people can sign in. Everything that touches
// storage is in this file, so swapping it out should not affect the UI.

const { load, save, useItems } = createLocalStore<Stack, SavedStack>(
  "stackpager.stacks.v1",
  sampleStacks,
  completeStack,
);

/** Returns null during server rendering and hydration, before storage is readable. */
export const useStacks = useItems;

/** The parts of a stack people fill in themselves. */
export type StackInput = Pick<Stack, "name" | "toolIds" | "versions" | "rules">;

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

  const stack: Stack = {
    ...input,
    since: startDates(input.toolIds),
    id,
    paused: false,
    handled: [],
    alertsSince: daysAgo(NEW_STACK_DAYS),
  };
  save([stack, ...stacks]);
  return stack;
}

/** Keeps the id, so links to the stack survive a rename. */
export function updateStack(id: string, input: StackInput) {
  save(
    load().map((stack) =>
      stack.id === id ? { ...stack, ...input, since: startDates(input.toolIds, stack.since) } : stack,
    ),
  );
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
