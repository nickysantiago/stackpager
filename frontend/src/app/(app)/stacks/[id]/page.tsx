import type { Metadata } from "next";
import { StackDetail } from "@/components/app/stack-detail";

export const metadata: Metadata = { title: "Stack" };

export default async function StackPage({ params, searchParams }: PageProps<"/stacks/[id]">) {
  const { id } = await params;
  const { created, saved } = await searchParams;
  const notice = created === "1" ? "created" : saved === "1" ? "saved" : undefined;
  return <StackDetail id={id} notice={notice} />;
}
