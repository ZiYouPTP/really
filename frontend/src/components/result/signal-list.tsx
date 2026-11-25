import type { Signal } from "@/lib/api/types";
import { STATUS_STYLE } from "./verdict";

export function SignalList({ signals }: { signals: Signal[] }) {
  return (
    <ul className="divide-y divide-ink-900/8 rounded-xl border border-ink-900/8 bg-white">
      {signals.map((signal) => {
        const style = STATUS_STYLE[signal.status];
        const Icon = style.icon;
        return (
          <li key={signal.id} className="p-4">
            <div className="flex items-center gap-2.5">
              <Icon size={18} strokeWidth={1.75} className={`shrink-0 ${style.text}`} aria-label={style.label} />
              <span className="flex-1 text-sm font-medium text-ink-900">{signal.label}</span>
              <span className="text-xs text-ink-500">trọng số {signal.weight}%</span>
              <span className="w-8 text-right text-sm font-medium tabular-nums text-ink-900">{signal.score}</span>
            </div>
            <div className="ml-7 mt-2 h-1 rounded-full bg-ink-100">
              <div className={`h-1 rounded-full ${style.bar}`} style={{ width: `${signal.score}%` }} />
            </div>
            <p className="ml-7 mt-2 text-sm leading-relaxed text-ink-600">{signal.detail}</p>
          </li>
        );
      })}
    </ul>
  );
}
