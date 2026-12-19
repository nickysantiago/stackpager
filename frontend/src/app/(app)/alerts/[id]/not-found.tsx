import Link from "next/link";
import { Panel } from "@/components/app/panel";
import { buttonClass } from "@/components/button";

export default function AlertNotFound() {
  return (
    <Panel className="flex flex-col items-center px-6 py-20 text-center">
      <h1 className="text-lg font-medium">This alert doesn&apos;t exist</h1>
      <p className="mt-2 mb-6 text-sm text-ink-2">Check the address, or find it in your alerts.</p>
      <Link href="/alerts" className={buttonClass("secondary")}>
        Go to alerts
      </Link>
    </Panel>
  );
}
