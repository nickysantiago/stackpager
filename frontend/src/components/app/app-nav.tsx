"use client";

import { Bell, Layers } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSummary } from "@/lib/matches";
import { useStacks } from "@/lib/stack-store";
import { account, stackStatus } from "@/lib/stacks";
import { Logo } from "../logo";
import { StatusDot } from "../status";
import { ThemeToggle } from "../theme-toggle";

const links = [
  { href: "/stacks", label: "Stacks", icon: Layers },
  { href: "/alerts", label: "Alerts", icon: Bell },
];

export function AppNav() {
  const pathname = usePathname();
  const stacks = useStacks();
  const { data } = useSummary(stacks);

  const itemClass = (active: boolean) =>
    `flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors ${
      active ? "bg-raised font-medium text-ink" : "text-ink-2 hover:bg-raised/60 hover:text-ink"
    }`;

  return (
    <div className="sticky top-0 z-30 flex items-center gap-2 border-b sm:gap-4 border-line bg-canvas px-4 py-2.5 lg:h-dvh lg:flex-col lg:items-stretch lg:gap-7 lg:border-r lg:border-b-0 lg:px-3 lg:py-5">
      <Link href="/" className="rounded-lg lg:px-2.5">
        <Logo />
      </Link>

      <nav aria-label="Main" className="ml-auto flex gap-1 lg:ml-0 lg:flex-col">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
              <Icon className="size-4 max-sm:hidden" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* On larger screens the toggle sits in the bar above the page instead. */}
      <ThemeToggle className="lg:hidden" />

      {stacks && stacks.length > 0 && (
        <nav aria-label="Your stacks" className="hidden min-h-0 flex-1 flex-col gap-1 overflow-y-auto lg:flex">
          <p className="px-2.5 pb-1 text-[13px] text-ink-3">Your stacks</p>
          {stacks.map((stack) => {
            const active = pathname === `/stacks/${stack.id}` || pathname === `/stacks/${stack.id}/edit`;
            return (
              <Link
                key={stack.id}
                href={`/stacks/${stack.id}`}
                aria-current={active ? "page" : undefined}
                className={itemClass(active)}
              >
                <span className="grid size-4 place-items-center">
                  <StatusDot status={stackStatus(stack, data?.stacks[stack.id])} className="size-2" />
                </span>
                <span className="truncate">{stack.name}</span>
              </Link>
            );
          })}
        </nav>
      )}

      <div className="hidden border-t border-line px-2.5 pt-4 text-[13px] lg:mt-auto lg:block">
        <p className="font-medium">{account.name}</p>
        <p className="text-ink-3">{account.email}</p>
      </div>
    </div>
  );
}
