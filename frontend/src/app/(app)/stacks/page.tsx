import type { Metadata } from "next";
import { StackList } from "@/components/app/stack-list";

export const metadata: Metadata = { title: "Stacks" };

export default function StacksPage() {
  return <StackList />;
}
