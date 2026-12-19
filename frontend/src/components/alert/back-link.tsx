"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useFeedAddress } from "@/lib/filters";

/** Back to the list of alerts, with the filters it had. */
export function BackLink() {
  return (
    <Link href={useFeedAddress()} className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
      <ChevronLeft className="size-4" aria-hidden="true" />
      Alerts
    </Link>
  );
}
