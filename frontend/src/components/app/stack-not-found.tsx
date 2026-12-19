import Link from "next/link";
import { buttonClass } from "../button";
import { Panel } from "./panel";

export function StackNotFound() {
  return (
    <Panel className="flex flex-col items-center px-6 py-20 text-center">
      <h1 className="text-lg font-medium">This stack doesn&apos;t exist</h1>
      <p className="mt-2 mb-6 text-sm text-ink-2">It may have been deleted.</p>
      <Link href="/stacks" className={buttonClass("secondary")}>
        Back to stacks
      </Link>
    </Panel>
  );
}
