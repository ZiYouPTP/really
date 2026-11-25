"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ProductThumb } from "@/components/ui/product-thumb";
import type { ClaimResult, RecommendedAction } from "@/lib/api/types";
import { useClaim } from "@/lib/claim-store";
import { findOrder, formatVnd } from "@/lib/orders";
import { PhotoEvidence } from "./photo-evidence";
import { SignalList } from "./signal-list";
import { VERDICT_STYLE } from "./verdict";

const ACTION_COPY: Record<RecommendedAction, { title: string; primary: string; secondary?: string }> = {
  REFUND: { title: "Đề xuất hoàn tiền ngay", primary: "Duyệt hoàn tiền", secondary: "Chuyển người xem xét" },
  REQUEST_MORE_PHOTOS: { title: "Đề xuất yêu cầu chụp lại", primary: "Gửi yêu cầu chụp lại", secondary: "Chuyển người xem xét" },
  HUMAN_REVIEW: { title: "Đề xuất chuyển người xem xét", primary: "Chuyển người xem xét", secondary: "Yêu cầu quay video" },
};

export function ResultView() {
  const router = useRouter();
  const { result, orderId, description, photos, reset } = useClaim();

  function startOver() {
    reset();
    router.push("/khieu-nai");
  }

  if (!result) {
    return (
      <>
        <PageHeader title="Kết quả thẩm định" backHref="/" />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-sm text-ink-600">Chưa có kết quả nào. Gửi ảnh khiếu nại để thẩm định</p>
          <LinkButton href="/khieu-nai">Tạo khiếu nại</LinkButton>
        </main>
      </>
    );
  }

  const order = findOrder(orderId);

  return (
    <>
      <PageHeader title="Kết quả thẩm định" backHref="/" />
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 pb-10 pt-5">
        <VerdictCard result={result} />

        {order ? (
          <section className="flex items-center gap-3 rounded-xl border border-ink-900/8 bg-white p-3">
            <ProductThumb category={order.category} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink-900">{order.product}</p>
              <p className="mt-0.5 truncate text-xs text-ink-500">
                <span className="font-mono">{order.id}</span> · {formatVnd(order.price)}
              </p>
            </div>
            {description ? (
              <p className="max-w-[40%] truncate text-xs text-ink-500" title={description}>
                {description}
              </p>
            ) : null}
          </section>
        ) : null}

        <DecisionCard key={result.recommended_action} action={result.recommended_action} />

        <section>
          <h2 className="text-sm font-medium text-ink-900">Ảnh và vùng bất thường</h2>
          <div className="mt-3">
            <PhotoEvidence photos={photos} signals={result.signals} />
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium text-ink-900">5 tín hiệu thẩm định</h2>
          <p className="mt-1 text-xs text-ink-500">Điểm tổng là trung bình có trọng số, thang 100</p>
          <div className="mt-3">
            <SignalList signals={result.signals} />
          </div>
        </section>

        <ReplyDraft text={result.suggested_reply} />

        <Button variant="secondary" size="lg" onClick={startOver}>
          Tạo khiếu nại khác
        </Button>
      </main>
    </>
  );
}

function VerdictCard({ result }: { result: ClaimResult }) {
  const style = VERDICT_STYLE[result.verdict];
  const Icon = style.icon;
  return (
    <section className={`rounded-2xl border-2 ${style.border} ${style.soft} p-5`}>
      <div className="flex items-start justify-between gap-4">
        <div className={`flex items-center gap-2 ${style.text}`}>
          <Icon size={22} strokeWidth={1.75} />
          <span className="text-lg font-semibold">{style.label}</span>
        </div>
        <p className="text-right">
          <span className="text-3xl font-semibold tabular-nums text-ink-900">{result.score}</span>
          <span className="text-sm text-ink-500">/100</span>
        </p>
      </div>
      <p className="mt-3 text-sm font-medium text-ink-900">{result.summary}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-700">{result.explanation}</p>
    </section>
  );
}

function DecisionCard({ action }: { action: RecommendedAction }) {
  const copy = ACTION_COPY[action];
  const [decided, setDecided] = useState<string | null>(null);

  return (
    <section className="rounded-xl border border-ink-900/8 bg-white p-4">
      <h2 className="text-sm font-medium text-ink-900">{copy.title}</h2>
      {decided ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-ink-700">
          <Check size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-good" />
          Đã ghi nhận: {decided.toLowerCase()}. Bản demo chưa nối hệ thống hoàn tiền thật
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => setDecided(copy.primary)}>{copy.primary}</Button>
          {copy.secondary ? (
            <Button variant="secondary" onClick={() => setDecided(copy.secondary ?? "")}>
              {copy.secondary}
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
}

function ReplyDraft({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-ink-900">Phản hồi soạn sẵn cho người mua</h2>
        <Button variant="ghost" onClick={handleCopy} className="-mr-2 h-8 px-2">
          {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={1.75} />}
          {copied ? "Đã chép" : "Chép"}
        </Button>
      </div>
      <p className="mt-2 rounded-xl border border-ink-900/8 bg-white p-4 text-sm leading-relaxed text-ink-700">{text}</p>
    </section>
  );
}
