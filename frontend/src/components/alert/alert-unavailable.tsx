"use client";

import { useRouter } from "next/navigation";
import { LoadError } from "../app/load-error";
import { Panel } from "../app/panel";

/** Takes the place of an alert when the API can't be reached. */
export function AlertUnavailable() {
  const router = useRouter();
  return (
    <Panel>
      {/* The page is made on the server, so it has to be fetched again. */}
      <LoadError onRetry={() => router.refresh()} />
    </Panel>
  );
}
