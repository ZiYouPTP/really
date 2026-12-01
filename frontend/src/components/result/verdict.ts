import {
  CircleAlert,
  CircleCheck,
  CircleX,
  MinusCircle,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import type { SignalStatus, Verdict } from "@/lib/api/types";

export const VERDICT_STYLE: Record<
  Verdict,
  { label: string; icon: typeof ShieldCheck; text: string; soft: string; border: string }
> = {
  TRUSTED: {
    label: "Đáng tin",
    icon: ShieldCheck,
    text: "text-good dark:text-emerald-300",
    soft: "bg-good-soft dark:bg-emerald-950/50",
    border: "border-good dark:border-emerald-600/80",
  },
  NEED_MORE_EVIDENCE: {
    label: "Cần thêm bằng chứng",
    icon: ShieldQuestion,
    text: "text-warn dark:text-amber-300",
    soft: "bg-warn-soft dark:bg-amber-950/50",
    border: "border-warn dark:border-amber-600/80",
  },
  SUSPECTED_FAKE: {
    label: "Nghi ảnh giả",
    icon: ShieldAlert,
    text: "text-bad dark:text-red-300",
    soft: "bg-bad-soft dark:bg-red-950/50",
    border: "border-bad dark:border-red-600/80",
  },
};

export const STATUS_STYLE: Record<
  SignalStatus,
  { label: string; icon: typeof CircleCheck; text: string; bar: string; box: string }
> = {
  pass: {
    label: "Đạt",
    icon: CircleCheck,
    text: "text-good dark:text-emerald-400",
    bar: "bg-good dark:bg-emerald-500",
    box: "border-good dark:border-emerald-400",
  },
  warn: {
    label: "Cần xem",
    icon: CircleAlert,
    text: "text-warn dark:text-amber-400",
    bar: "bg-warn dark:bg-amber-500",
    box: "border-warn dark:border-amber-400",
  },
  fail: {
    label: "Không đạt",
    icon: CircleX,
    text: "text-bad dark:text-red-400",
    bar: "bg-bad dark:bg-red-500",
    box: "border-bad dark:border-red-400",
  },
  not_applicable: {
    label: "Không áp dụng",
    icon: MinusCircle,
    text: "text-ink-500 dark:text-zinc-400",
    bar: "bg-ink-300 dark:bg-zinc-600",
    box: "border-ink-300 dark:border-zinc-500",
  },
};
