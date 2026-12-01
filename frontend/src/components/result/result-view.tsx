"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { SellerDecisionPill } from "@/components/orders/order-badges";
import { ErrorStateCard, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button, LinkButton } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { isMockApi } from "@/lib/api/client";
import { ApiError, type Claim, type ClaimResult } from "@/lib/api/types";
import { pollClaimVerification } from "@/lib/api/verification-api";
import { useClaim } from "@/lib/claim-store";
import { findOrderFromList, formatVnd, getOrderImageSrc } from "@/lib/orders";
import { PhotoEvidence } from "./photo-evidence";
import { SignalList } from "./signal-list";
import { VERDICT_STYLE } from "./verdict";

export function ResultView({ claimId }: { claimId?: string }) {
  const router = useRouter();
  const {
    currentUser,
    authChecked,
    result,
    orderId,
    activeClaimId,
    description,
    photos,
    steps,
    orders,
    claims,
    fetchClaimById,
    fetchOrderById,
    reset,
  } = useClaim();

  const targetClaimId = claimId || activeClaimId;

  const claimInStore = targetClaimId
    ? claims.find((c) => c.claimId === targetClaimId || c.orderId === targetClaimId)
    : orderId
      ? claims.find((c) => c.orderId === orderId)
      : undefined;

  const [remoteState, setRemoteState] = useState<{
    id: string;
    claim?: Claim;
    error?: unknown;
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!isMockApi && authChecked && !currentUser) {
      router.replace("/");
    }
  }, [authChecked, currentUser, router]);

  useEffect(() => {
    if (isMockApi || !targetClaimId || !authChecked || !currentUser) return;
    if (claimInStore?.result && claimInStore.status !== "processing") return;

    const controller = new AbortController();

    async function load() {
      const fetched = await fetchClaimById(targetClaimId!, controller.signal);
      if (fetched.status === "processing" && !fetched.result) {
        const completed = await pollClaimVerification(fetched.claimId, {
          intervalMs: 2500,
          maxAttempts: 24,
          signal: controller.signal,
        });
        if (completed.claim) {
          setRemoteState({ id: targetClaimId!, claim: completed.claim });
          return;
        }
        setRemoteState({
          id: targetClaimId!,
          claim: { ...fetched, status: "pending_review", result: completed.result },
        });
        return;
      }
      setRemoteState({ id: targetClaimId!, claim: fetched });
    }

    load().catch((err) => {
      if (err instanceof ApiError && err.code === "request_aborted") return;
      if (!controller.signal.aborted) {
        setRemoteState({ id: targetClaimId!, error: err });
      }
    });

    return () => {
      controller.abort();
    };
  }, [
    targetClaimId,
    authChecked,
    currentUser,
    claimInStore?.result,
    claimInStore?.status,
    retryCount,
    fetchClaimById,
  ]);

  const effectiveClaim =
    claimInStore ??
    (remoteState !== null && remoteState.id === targetClaimId ? remoteState.claim : undefined);
  const activeError =
    remoteState !== null && remoteState.id === targetClaimId ? remoteState.error : undefined;

  const canUseSessionResult =
    Boolean(result) && (!claimId || claimId === activeClaimId || isMockApi);

  const resolvedResult =
    effectiveClaim?.result ?? (canUseSessionResult ? result : undefined);

  const resolvedOrderId = effectiveClaim?.orderId ?? orderId;
  const order = findOrderFromList(orders, resolvedOrderId);

  useEffect(() => {
    if (isMockApi || !authChecked || !currentUser || !resolvedOrderId || order) return;
    const controller = new AbortController();
    fetchOrderById(resolvedOrderId, controller.signal).catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [authChecked, currentUser, resolvedOrderId, order, fetchOrderById]);

  function startOver() {
    reset();
    router.push("/khieu-nai");
  }

  if (!isMockApi && (!authChecked || !currentUser)) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-6">
          <LoadingStateCard
            label={authChecked ? "Đang chuyển về trang đăng nhập…" : "Đang kiểm tra phiên đăng nhập…"}
          />
        </main>
      </div>
    );
  }

  const isLoadingRemote =
    !isMockApi &&
    Boolean(targetClaimId) &&
    !resolvedResult &&
    !activeError &&
    remoteState?.id !== targetClaimId;

  const isProcessingClaim =
    effectiveClaim?.status === "processing" && !resolvedResult;

  if (isLoadingRemote || isProcessingClaim) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-6">
          <LoadingStateCard
            label={
              isProcessingClaim
                ? "Hệ thống đang phân tích ảnh. Bạn có thể chờ ở trang này…"
                : "Đang tải kết quả thẩm định…"
            }
          />
        </main>
      </div>
    );
  }

  if (activeError && !resolvedResult) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6">
          <div className="w-full">
            <ErrorStateCard
              error={activeError}
              fallback="Không tải được kết quả khiếu nại này"
              onRetry={() => {
                setRemoteState(null);
                setRetryCount((n) => n + 1);
              }}
            />
          </div>
          <LinkButton href="/don-hang" variant="secondary">
            Quay lại quản lý đơn hàng
          </LinkButton>
        </main>
      </div>
    );
  }

  if (!resolvedResult) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-sm text-ink-600 dark:text-zinc-300">
            Chưa có kết quả nào. Chọn đơn hàng và gửi ảnh CAPTCHA để thẩm định
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <LinkButton href="/don-hang" variant="secondary">
              Quản lý đơn hàng
            </LinkButton>
            <LinkButton href="/khieu-nai">Tạo khiếu nại</LinkButton>
          </div>
        </main>
      </div>
    );
  }

  const resolvedDescription = effectiveClaim?.description || description;
  const sessionPhotosMatchingClaim =
    !claimId || claimId === activeClaimId || effectiveClaim?.orderId === orderId ? photos : [];

  return (
    <div className="bg-editorial-grid flex min-h-dvh flex-col overflow-x-hidden">
      <WorkspaceHeader />

      <main className="w-full flex-1 px-4 pb-14 pt-6 sm:px-6 lg:px-10 xl:px-14">
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Cột trái: Kết luận + Ảnh CAPTCHA + Trạng thái từ Người bán */}
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
            <VerdictCard result={resolvedResult} claimId={effectiveClaim?.claimId ?? targetClaimId} />

            {order ? (
              <section className="flex items-center gap-3 rounded-xl border border-ink-900/8 bg-white p-3.5 dark:border-white/10 dark:bg-zinc-900">
                <ProductThumb
                  category={order.category}
                  imageUrl={getOrderImageSrc(order)}
                  alt={order.product}
                  size={48}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                    {order.product}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-ink-500 dark:text-zinc-400">
                    <span className="font-mono">{order.id}</span> · {order.shop} ·{" "}
                    {formatVnd(order.totalPrice)}
                  </p>
                </div>
                {resolvedDescription ? (
                  <p
                    className="max-w-[38%] truncate text-xs text-ink-500 dark:text-zinc-400"
                    title={resolvedDescription}
                  >
                    {resolvedDescription}
                  </p>
                ) : null}
              </section>
            ) : null}

            {effectiveClaim ? (
              <section className="rounded-xl border border-ink-900/8 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                    Trạng thái xử lý từ Người bán
                  </h2>
                  <SellerDecisionPill decision={effectiveClaim.sellerDecision} />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-600 dark:text-zinc-300">
                  {effectiveClaim.sellerDecision === "pending"
                    ? "Báo cáo AI và 3 ảnh CAPTCHA đã được chuyển tới trang Người bán / Admin để duyệt hoàn tiền."
                    : effectiveClaim.sellerNote ||
                      "Người bán đã cập nhật phản hồi cho yêu cầu của bạn."}
                </p>
              </section>
            ) : null}

            <section>
              <h2 className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                Bộ ảnh CAPTCHA và vùng đối chiếu
              </h2>
              <div className="mt-3">
                <PhotoEvidence
                  photos={sessionPhotosMatchingClaim}
                  signals={resolvedResult.signals}
                  steps={steps}
                  savedSnapshots={effectiveClaim?.evidencePhotos}
                />
              </div>
            </section>
          </div>

          {/* Cột phải: 5 tín hiệu AI + Phản hồi soạn sẵn + Điều hướng */}
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
            <section>
              <h2 className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                5 tín hiệu thẩm định
              </h2>
              <p className="mt-1 text-xs text-ink-500 dark:text-zinc-400">
                Điểm tổng là trung bình có trọng số, thang 100
              </p>
              <div className="mt-3">
                <SignalList signals={resolvedResult.signals} />
              </div>
            </section>

            <ReplyDraft text={resolvedResult.suggested_reply} />

            <div className="flex flex-wrap gap-3">
              <LinkButton href="/don-hang" variant="secondary" size="lg" className="flex-1">
                Về quản lý đơn hàng
              </LinkButton>
              <Button variant="primary" size="lg" className="flex-1" onClick={startOver}>
                Gửi khiếu nại khác
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function VerdictCard({ result, claimId }: { result: ClaimResult; claimId?: string }) {
  const style = VERDICT_STYLE[result.verdict];
  const Icon = style.icon;
  return (
    <section className={`rounded-2xl border-2 ${style.border} ${style.soft} p-5`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className={`flex items-center gap-2 ${style.text}`}>
            <Icon size={22} strokeWidth={1.75} />
            <span className="text-lg font-semibold">{style.label}</span>
          </div>
          {claimId ? (
            <p className="mt-1 font-mono text-[11px] text-ink-500 dark:text-zinc-400">
              Hồ sơ: {claimId}
            </p>
          ) : null}
        </div>
        <p className="text-right">
          <span className="text-3xl font-semibold tabular-nums text-ink-900 dark:text-zinc-50">
            {result.score}
          </span>
          <span className="text-sm text-ink-500 dark:text-zinc-400">/100</span>
        </p>
      </div>
      <p className="mt-3 text-sm font-medium text-ink-900 dark:text-zinc-100">{result.summary}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-700 dark:text-zinc-200">
        {result.explanation}
      </p>
      {result.verdict === "SUSPECTED_FAKE" ? (
        <p className="mt-3 rounded-lg border border-bad/25 bg-white/80 px-3 py-2 text-xs text-bad dark:border-red-800/60 dark:bg-zinc-900/80 dark:text-red-300">
          Kết quả AI chỉ mang tính gợi ý. Với mức Nghi ảnh giả, người bán nên kiểm tra thủ công
          trước khi quyết định.
        </p>
      ) : null}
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
        <h2 className="text-sm font-medium text-ink-900 dark:text-zinc-100">
          Phản hồi gợi ý cho người bán
        </h2>
        <Button variant="ghost" onClick={handleCopy} className="-mr-2 h-8 px-2">
          {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={1.75} />}
          {copied ? "Đã chép" : "Chép"}
        </Button>
      </div>
      <p className="mt-2 rounded-xl border border-ink-900/8 bg-white p-4 text-sm leading-relaxed text-ink-700 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200">
        {text}
      </p>
    </section>
  );
}
