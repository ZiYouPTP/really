import {
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Store,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import type { ClaimStatus, Verdict } from "@/lib/api/types";
import type { SellerDecision } from "@/lib/claim-store";
import type { OrderStatus, ShopBadge } from "@/lib/orders";

export function ShopBadgeTag({ badge }: { badge: ShopBadge }) {
  if (!badge) {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-ink-100 text-ink-600 dark:bg-zinc-800 dark:text-zinc-300">
        <Store size={12} strokeWidth={1.75} />
      </span>
    );
  }
  if (badge === "Mall") {
    return (
      <span className="inline-flex items-center rounded bg-ink-900 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white dark:bg-zinc-100 dark:text-zinc-950">
        Mall
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-[#e7d4a5] bg-[#fbf3df] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#7a5200] dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300">
      Star Shop
    </span>
  );
}

const CLAIM_PILL: Record<Verdict, { label: string; cls: string; icon: typeof ShieldCheck }> = {
  TRUSTED: {
    label: "AI: Đáng tin",
    cls: "bg-good-soft text-good border-good/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
    icon: ShieldCheck,
  },
  NEED_MORE_EVIDENCE: {
    label: "AI: Thiếu căn cứ",
    cls: "bg-warn-soft text-warn border-warn/20 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
    icon: ShieldQuestion,
  },
  SUSPECTED_FAKE: {
    label: "AI: Nghi ảnh giả",
    cls: "bg-bad-soft text-bad border-bad/20 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70",
    icon: ShieldAlert,
  },
};

export function ClaimVerdictPill({ verdict }: { verdict: Verdict }) {
  const item = CLAIM_PILL[verdict];
  const Icon = item.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${item.cls}`}
    >
      <Icon size={12} strokeWidth={2} />
      {item.label}
    </span>
  );
}

const DECISION_PILL: Record<
  SellerDecision,
  { label: string; cls: string; icon: typeof Clock }
> = {
  pending: {
    label: "Chờ shop duyệt",
    cls: "bg-warn-soft text-warn border-warn/20 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
    icon: Clock,
  },
  approved: {
    label: "Shop đã duyệt hoàn tiền",
    cls: "bg-good-soft text-good border-good/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
    icon: CheckCircle2,
  },
  retake_requested: {
    label: "Yêu cầu chụp lại",
    cls: "bg-captcha-soft text-captcha border-captcha/20 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70",
    icon: RotateCcw,
  },
  rejected: {
    label: "Shop từ chối hoàn",
    cls: "bg-bad-soft text-bad border-bad/20 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70",
    icon: XCircle,
  },
};

/** Khiếu nại AI chưa chấm được (status failed) không chờ shop duyệt: người mua phải gửi lại. */
export function ClaimStatusPill({
  status,
  decision,
}: {
  status: ClaimStatus;
  decision: SellerDecision;
}) {
  if (status !== "failed") return <SellerDecisionPill decision={decision} />;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ink-900/15 bg-ink-50 px-2 py-0.5 text-xs font-medium text-ink-600 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-300">
      <TriangleAlert size={12} strokeWidth={2} />
      Chưa thẩm định được
    </span>
  );
}

export function SellerDecisionPill({ decision }: { decision: SellerDecision }) {
  const item = DECISION_PILL[decision];
  const Icon = item.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${item.cls}`}
    >
      <Icon size={12} strokeWidth={2} />
      {item.label}
    </span>
  );
}

const ORDER_STATUS_TONE: Record<OrderStatus, string> = {
  pending: "text-ink-600 dark:text-zinc-300",
  shipping: "text-captcha dark:text-blue-400",
  delivered: "text-emerald-700 dark:text-emerald-400",
  return_review: "text-warn dark:text-amber-400",
  refunded: "text-good dark:text-emerald-400",
  cancelled: "text-ink-500 dark:text-zinc-400",
};

export function orderStatusTone(status: OrderStatus): string {
  return ORDER_STATUS_TONE[status];
}
