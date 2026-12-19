"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { newsLabels, sampleAlerts, severityLabels, type Alert } from "@/lib/alerts";
import { getTool } from "@/lib/catalog";

const MESSAGE_MS = 4500;

const messages = ["cve-2025-55182", "cve-2025-49844", "postgresql-13-eol", "cve-2025-1974"]
  .map((id) => sampleAlerts.find((alert) => alert.id === id))
  .filter((alert): alert is Alert => alert !== undefined);

/**
 * A working pager: the keys page through sample alerts, and it advances by itself until used.
 * It is a dark object in both themes, so its colors are fixed instead of themed.
 */
export function Pager() {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [used, setUsed] = useState(false);
  const alert = messages[index];
  const isCritical = alert.kind === "vulnerability" && alert.severity === "critical";

  useEffect(() => {
    if (hovered || used || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % messages.length), MESSAGE_MS);
    return () => clearInterval(timer);
  }, [hovered, used]);

  function page(by: number) {
    setUsed(true);
    setIndex((i) => (i + by + messages.length) % messages.length);
  }

  const keyClass =
    "grid h-9 w-14 place-items-center rounded-full bg-[#2b313d] text-[#aab2c0] shadow-[inset_0_1px_0_#4a5264,0_2px_0_#0b0d12] transition-transform hover:text-white active:translate-y-0.5 active:shadow-[inset_0_1px_0_#4a5264]";

  return (
    <div
      role="group"
      aria-label="Pager showing sample alerts"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="w-full max-w-[27rem] rotate-[-4deg] rounded-[2.25rem] bg-linear-to-b from-[#2c323e] to-[#171b23] p-4 shadow-[inset_0_1px_0_#566074,inset_0_-2px_0_#0b0d12,0_40px_80px_-20px_#000] light:shadow-[inset_0_1px_0_#566074,inset_0_-2px_0_#0b0d12,0_40px_60px_-24px_rgb(18_21_28/0.55)] sm:p-5"
    >
      <div className="rounded-[1.4rem] bg-[#07080b] p-3 shadow-[inset_0_2px_6px_#000,0_1px_0_#3a4150] sm:p-3.5">
        <div className="relative h-56 overflow-hidden rounded-lg bg-lcd px-4 py-3 font-lcd text-lcd-ink shadow-[inset_0_3px_10px_rgb(27_36_18/0.45)] sm:h-52">
          <div className="flex justify-between text-lg leading-none opacity-75">
            <span>
              MSG {index + 1}/{messages.length}
            </span>
            <span>{getTool(alert.toolId)?.name.toUpperCase()}</span>
          </div>
          <div key={alert.id} className="mt-3 animate-lcd-in">
            <p className="inline-block bg-lcd-ink px-2 text-xl leading-7 text-lcd uppercase">
              {alert.kind === "vulnerability"
                ? `${severityLabels[alert.severity]} ${alert.cvss.toFixed(1)}`
                : newsLabels[alert.kind]}
            </p>
            <p className="mt-2 text-2xl leading-6 sm:text-[1.65rem] sm:leading-[1.65rem]">{alert.title}</p>
            <p className="mt-2 text-xl leading-5 opacity-80">&gt; {alert.action}</p>
          </div>
          <div
            className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent_0_2px,rgb(27_36_18/0.07)_2px_3px)]"
            aria-hidden="true"
          />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between px-2">
        <span className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[#838c9c]">
          <span
            className={`size-2.5 rounded-full ${isCritical ? "animate-pulse bg-[#f4575a] shadow-[0_0_12px_#f4575a]" : "bg-[#3a4150]"}`}
            aria-hidden="true"
          />
          stackpager
        </span>
        <span className="flex gap-2">
          <button type="button" aria-label="Previous message" className={keyClass} onClick={() => page(-1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Next message" className={keyClass} onClick={() => page(1)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </span>
      </div>
    </div>
  );
}
