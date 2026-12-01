import { isMockApi } from "@/lib/api/client";

export function MockBadge() {
  if (!isMockApi) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-900/10 bg-white px-2.5 py-1 text-xs text-ink-600 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-300">
      <span className="h-1.5 w-1.5 rounded-full bg-warn dark:bg-amber-400" />
      API giả lập
    </span>
  );
}
