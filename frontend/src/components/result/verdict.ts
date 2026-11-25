import { CircleAlert, CircleCheck, CircleX, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import type { SignalStatus, Verdict } from "@/lib/api/types";

export const VERDICT_STYLE: Record<
  Verdict,
  { label: string; icon: typeof ShieldCheck; text: string; soft: string; border: string }
> = {
  TRUSTED: { label: "Đáng tin", icon: ShieldCheck, text: "text-good", soft: "bg-good-soft", border: "border-good" },
  NEED_MORE_EVIDENCE: {
    label: "Cần thêm bằng chứng",
    icon: ShieldQuestion,
    text: "text-warn",
    soft: "bg-warn-soft",
    border: "border-warn",
  },
  SUSPECTED_FAKE: { label: "Nghi ảnh giả", icon: ShieldAlert, text: "text-bad", soft: "bg-bad-soft", border: "border-bad" },
};

export const STATUS_STYLE: Record<
  SignalStatus,
  { label: string; icon: typeof CircleCheck; text: string; bar: string; box: string }
> = {
  pass: { label: "Đạt", icon: CircleCheck, text: "text-good", bar: "bg-good", box: "border-good" },
  warn: { label: "Cần xem", icon: CircleAlert, text: "text-warn", bar: "bg-warn", box: "border-warn" },
  fail: { label: "Không đạt", icon: CircleX, text: "text-bad", bar: "bg-bad", box: "border-bad" },
};
