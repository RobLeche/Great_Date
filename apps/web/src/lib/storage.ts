import { useCallback, useEffect, useState } from "react";

const EVT = "gd-storage";

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: keep going in memory */
  }
  window.dispatchEvent(new CustomEvent(EVT, { detail: key }));
}

/** localStorage-backed state that stays in sync across components and tabs. */
export function useStored<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readJSON(key, fallback));

  useEffect(() => {
    const sync = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent).detail;
      if (k === key) setValue(readJSON(key, fallback));
    };
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
    // fallback is a literal at call sites; key is the identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(readJSON(key, fallback)) : v;
      writeJSON(key, next);
      setValue(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  return [value, set];
}

export const KEYS = {
  profile: "gd-profile",
  itineraries: "gd-itineraries",
  favorites: "gd-favorites",
  reviews: "gd-reviews",
  occasions: "gd-occasions",
  history: "gd-history", // place ids used in past plans (the "don't repeat" memory)
  draft: "gd-draft",
} as const;

export function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}
