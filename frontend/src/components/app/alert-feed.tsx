"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { rememberFeed } from "@/lib/filters";
import { useStacks } from "@/lib/stack-store";
import { AlertRow } from "../alert-row";
import { AlertList } from "./alert-list";
import { LoadingPanel } from "./panel";

const empty = {
  open: "Nothing open in your stacks.",
  handled: "You haven't marked any alerts as handled.",
  all: "No alerts here yet.",
};

/** The alerts of every stack that isn't paused. */
export function AlertFeed() {
  const stacks = useStacks();
  const query = useSearchParams().toString();
  useEffect(() => rememberFeed(query), [query]);
  if (!stacks) return <LoadingPanel />;
  const names = new Map(stacks.map(({ id, name }) => [id, name]));

  return (
    <AlertList stacks={stacks.filter(({ paused }) => !paused)} empty={empty}>
      {(alert, handled) => (
        <AlertRow
          key={alert.id}
          alert={alert}
          handled={handled}
          footer={
            <p className="mt-2 flex flex-wrap gap-x-3 text-[13px] text-ink-3">
              In
              {alert.stacks.map((id) => (
                <Link
                  key={id}
                  href={`/stacks/${id}`}
                  prefetch={false}
                  className="relative z-10 text-ink-2 hover:text-ink"
                >
                  {names.get(id)}
                </Link>
              ))}
            </p>
          }
        />
      )}
    </AlertList>
  );
}
