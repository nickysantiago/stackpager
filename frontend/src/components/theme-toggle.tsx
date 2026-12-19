"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { THEME_KEY, type Theme } from "@/lib/theme";

// The data-theme attribute on <html> is the source of truth, because the script
// in the document head sets it before React loads.

function current(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function apply(theme: Theme) {
  if (theme === "light") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
}

const listeners = new Set<() => void>();

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_KEY) return;
    apply(event.newValue === "light" ? "light" : "dark");
    notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

function setTheme(theme: Theme) {
  apply(theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be blocked. The theme still applies until reload.
  }
  listeners.forEach((notify) => notify());
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, current, () => "dark");
  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme === "light"}
      aria-label="Light mode"
      title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
      onClick={() => setTheme(theme === "light" ? "dark" : "light")}
      className={`inline-flex h-7 w-13 shrink-0 items-center rounded-full border border-line-strong bg-raised p-0.5 transition-colors hover:border-ink-3 ${className}`}
    >
      {/* Positioned by CSS instead of state, so it is right before React loads. */}
      <span className="grid size-5.5 place-items-center rounded-full bg-ink text-canvas transition-transform light:translate-x-6">
        <Moon className="size-3.5 light:hidden" aria-hidden="true" />
        <Sun className="hidden size-3.5 light:block" aria-hidden="true" />
      </span>
    </button>
  );
}
