import type { Metadata } from "next";
import { StackDetail } from "@/components/app/stack-detail";

export const metadata: Metadata = { title: "Stack" };

export default async function StackPage({ params, searchParams }: PageProps<"/stacks/[id]">) {
  const { id } = await params;
  const { created } = await searchParams;
  return <StackDetail id={id} justCreated={created === "1"} />;
}
