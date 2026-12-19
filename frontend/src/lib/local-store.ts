"use client";

import { useSyncExternalStore } from "react";

/**
 * A list saved in localStorage that components can subscribe to. It stands in
 * for the API until there is one.
 */
export function createLocalStore<T>(key: string, initial: T[]) {
  let cache: T[] | null = null;
  const listeners = new Set<() => void>();

  function load(): T[] {
    if (cache) return cache;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      cache = Array.isArray(saved) ? (saved as T[]) : initial;
    } catch {
      cache = initial;
    }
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
