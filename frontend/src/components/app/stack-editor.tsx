"use client";

import { useStacks } from "@/lib/stack-store";
import { StackBuilder } from "../builder/stack-builder";
import { LoadingPanel } from "./panel";
import { StackNotFound } from "./stack-not-found";

export function StackEditor({ id }: { id: string }) {
  const stacks = useStacks();
  if (!stacks) return <LoadingPanel />;

  const stack = stacks.find((entry) => entry.id === id);
  return stack ? <StackBuilder key={stack.id} stack={stack} /> : <StackNotFound />;
}
