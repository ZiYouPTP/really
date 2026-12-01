import { AlertCircle, LoaderCircle, RotateCw } from "lucide-react";
import { formatApiErrorDisplay } from "@/lib/api/client";
import { Button } from "./button";

export function LoadingStateCard({ label = "Đang tải dữ liệu…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-ink-900/8 bg-white px-6 py-12 text-center shadow-2xs dark:border-white/10 dark:bg-zinc-900"
    >
      <LoaderCircle
        size={22}
        strokeWidth={1.75}
        className="animate-spin text-captcha dark:text-blue-400"
      />
      <p className="text-sm text-ink-600 dark:text-zinc-300">{label}</p>
    </div>
  );
}

export function InlineErrorNotice({
  message,
  requestId,
  tone = "error",
  onRetry,
}: {
  message: string;
  requestId?: string;
  tone?: "error" | "warn";
  onRetry?: () => void;
}) {
  const toneCls =
    tone === "warn"
      ? "border-warn/25 bg-warn-soft text-warn dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300"
      : "border-bad/25 bg-bad-soft text-bad dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300";

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${toneCls}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertCircle size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="leading-relaxed">{message}</p>
          {requestId ? (
            <p className="mt-0.5 font-mono text-[10px] opacity-80">Mã tra cứu: {requestId}</p>
          ) : null}
        </div>
      </div>
      {onRetry ? (
        <Button type="button" variant="secondary" className="h-7 px-2.5 text-xs" onClick={onRetry}>
          <RotateCw size={12} strokeWidth={1.75} />
          Thử lại
        </Button>
      ) : null}
    </div>
  );
}

export function ErrorStateCard({
  error,
  fallback = "Không tải được dữ liệu từ máy chủ",
  onRetry,
}: {
  error: unknown;
  fallback?: string;
  onRetry?: () => void;
}) {
  const info = formatApiErrorDisplay(error, fallback);
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-bad/20 bg-white px-6 py-12 text-center shadow-2xs dark:border-red-900/50 dark:bg-zinc-900"
    >
      <AlertCircle size={22} strokeWidth={1.75} className="text-bad dark:text-red-400" />
      <p className="max-w-md text-sm font-medium text-ink-900 dark:text-zinc-100">{info.message}</p>
      {info.requestId ? (
        <p className="font-mono text-[11px] text-ink-500 dark:text-zinc-400">
          Mã tra cứu: {info.requestId}
        </p>
      ) : null}
      {onRetry ? (
        <Button type="button" variant="secondary" onClick={onRetry}>
          <RotateCw size={14} strokeWidth={1.75} />
          Thử lại
        </Button>
      ) : null}
    </div>
  );
}
