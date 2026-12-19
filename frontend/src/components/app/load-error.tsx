import { CloudOff } from "lucide-react";
import { buttonClass } from "../button";

/** Takes the place of alerts, so a failure never looks like there are none. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-5 py-14 text-center text-sm">
      <CloudOff className="size-6 text-ink-3" aria-hidden="true" />
      <p className="mt-3 font-medium">Alerts can&apos;t be loaded right now</p>
      <p className="mt-1 text-ink-2">Your stacks are still saved, but there may be alerts you don&apos;t see here.</p>
      <button type="button" className={buttonClass("secondary", "sm", "mt-4")} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
