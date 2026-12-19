import type { Metadata } from "next";
import { StackEditor } from "@/components/app/stack-editor";

export const metadata: Metadata = { title: "Edit stack" };

export default async function EditStackPage({ params }: PageProps<"/stacks/[id]/edit">) {
  const { id } = await params;
  return <StackEditor id={id} />;
}
