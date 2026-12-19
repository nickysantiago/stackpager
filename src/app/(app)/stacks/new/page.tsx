import type { Metadata } from "next";
import { StackBuilder } from "@/components/builder/stack-builder";
import { resolveTools } from "@/lib/catalog";

export const metadata: Metadata = { title: "Create stack" };

/** `?tools=react,redis` preselects tools, which is how the landing page links here. */
export default async function NewStackPage({ searchParams }: PageProps<"/stacks/new">) {
  const { tools } = await searchParams;
  const ids = typeof tools === "string" ? tools.split(",") : [];
  return <StackBuilder initialToolIds={resolveTools(ids).map((tool) => tool.id)} />;
}
