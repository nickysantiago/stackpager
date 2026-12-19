import { buttonClass } from "../button";

/** How many alerts to show at first, and to add each time. */
export const PAGE = 25;
/** The most the API gives at once. */
const MAX = 1000;

export function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3.5 text-[13px] text-ink-3">
      <p className="tabular-nums">
        Showing the newest {shown.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
      </p>
      {shown < MAX && (
        <button type="button" className={buttonClass("secondary", "sm")} onClick={onMore}>
          Show more
        </button>
      )}
    </div>
  );
}
