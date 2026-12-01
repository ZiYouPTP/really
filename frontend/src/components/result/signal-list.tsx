import type { Signal } from "@/lib/api/types";
import { STATUS_STYLE } from "./verdict";

export function SignalList({ signals }: { signals: Signal[] }) {
  return (
    <ul className="divide-y divide-ink-900/8 rounded-xl border border-ink-900/8 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-zinc-900">
      {signals.map((signal) => {
        const style = STATUS_STYLE[signal.status];
        const Icon = style.icon;
        const isNa = signal.status === "not_applicable";
        return (
          <li key={signal.id} className="p-4">
            <div className="flex items-center gap-2.5">
              <Icon
                size={18}
                strokeWidth={1.75}
                className={`shrink-0 ${style.text}`}
                aria-label={style.label}
              />
              <span className="flex-1 text-sm font-medium text-ink-900 dark:text-zinc-100">
                {signal.label}
              </span>
              {isNa ? (
                <span className="rounded-full border border-ink-900/10 bg-ink-50 px-2 py-0.5 text-[11px] font-medium text-ink-500 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-400">
                  Không áp dụng
                </span>
              ) : (
                <>
                  <span className="text-xs text-ink-500 dark:text-zinc-400">
                    trọng số {signal.weight}%
                  </span>
                  <span className="w-8 text-right font-mono text-sm font-medium tabular-nums text-ink-900 dark:text-zinc-100">
                    {signal.score}
                  </span>
                </>
              )}
            </div>
            {!isNa ? (
              <div className="ml-7 mt-2 h-1 rounded-full bg-ink-100 dark:bg-zinc-800">
                <div
                  className={`h-1 rounded-full ${style.bar}`}
                  style={{ width: `${signal.score}%` }}
                />
              </div>
            ) : null}
            <p className="ml-7 mt-2 text-sm leading-relaxed text-ink-600 dark:text-zinc-300">
              {signal.detail}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
