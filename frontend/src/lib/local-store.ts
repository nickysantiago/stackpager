"use client";

import { useSyncExternalStore } from "react";

/**
 * A list saved in localStorage that components can subscribe to. It stands in
 * for the API until people can sign in. `complete` fills in fields that items
 * saved by an older version don't have.
 */
export function createLocalStore<T, Saved = T>(key: string, initial: Saved[], complete: (item: Saved) => T) {
  let cache: T[] | null = null;
  const listeners = new Set<() => void>();

  function load(): T[] {
    if (cache) return cache;
    try {
      const text = localStorage.getItem(key);
      const saved: unknown = JSON.parse(text ?? "null");
      if (Array.isArray(saved)) {
        cache = (saved as Saved[]).map(complete);
        // Saved right away, so that a date filled in today is still the same tomorrow.
        const completed = JSON.stringify(cache);
        if (completed !== text) localStorage.setItem(key, completed);
      }
    } catch {
      cache = null;
    }
    cache ??= initial.map(complete);
    return cache;
  }

  function save(next: T[]) {
    cache = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked. The change still applies until reload.
    }
    listeners.forEach((notify) => notify());
  }

  function subscribe(notify: () => void) {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return;
      cache = null;
      notify();
    };
    listeners.add(notify);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(notify);
      window.removeEventListener("storage", onStorage);
    };
  }

  /** Returns null during server rendering and hydration, before storage is readable. */
  function useItems(): T[] | null {
    return useSyncExternalStore(subscribe, load, () => null);
  }

  return { load, save, useItems };
}
