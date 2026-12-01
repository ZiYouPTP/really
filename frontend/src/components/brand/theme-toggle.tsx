"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme-store";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      title={isDark ? "Giao diện tối · Bấm để chuyển sáng" : "Giao diện sáng · Bấm để chuyển tối"}
      onClick={toggleTheme}
      className="relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-ink-900/12 bg-ink-100 p-0.5 transition-colors hover:border-ink-900/25 dark:border-white/15 dark:bg-zinc-800 dark:hover:border-white/30"
    >
      <span className="flex w-full items-center justify-between px-1.5 text-ink-500 dark:text-zinc-400">
        <Sun size={12} strokeWidth={2} className={isDark ? "opacity-45" : "text-amber-500"} />
        <Moon size={12} strokeWidth={2} className={isDark ? "text-blue-400" : "opacity-45"} />
      </span>
      <span
        aria-hidden
        className={`absolute left-0.5 top-0.5 inline-flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white shadow-xs transition-transform duration-200 dark:bg-zinc-950 ${
          isDark ? "translate-x-6" : "translate-x-0"
        }`}
      >
        {isDark ? (
          <Moon size={13} strokeWidth={2.2} className="text-blue-400" />
        ) : (
          <Sun size={13} strokeWidth={2.2} className="text-amber-500" />
        )}
      </span>
    </button>
  );
}
