"use client";

import { useCallback, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";

const THEME_KEY = "really:theme:v1";
const THEME_EVENT = "really:theme-change";

let memoryTheme: ThemeMode = "light";

function readTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") {
      memoryTheme = stored;
      return stored;
    }
  } catch {
    // Dự phòng bằng memoryTheme nếu localStorage bị chặn.
  }
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return "dark";
  }
  return memoryTheme;
}

function subscribeTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

function applyDomTheme(mode: ThemeMode) {
  memoryTheme = mode;
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", mode === "dark");
    document.documentElement.style.colorScheme = mode;
  }
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Bỏ qua.
  }
  try {
    window.dispatchEvent(new Event(THEME_EVENT));
  } catch {
    // Bỏ qua.
  }
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, (): ThemeMode => "light");

  const setTheme = useCallback((mode: ThemeMode) => {
    applyDomTheme(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = readTheme() === "dark" ? "light" : "dark";
    applyDomTheme(next);
  }, []);

  return { theme, setTheme, toggleTheme };
}
