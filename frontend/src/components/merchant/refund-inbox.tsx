"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ImageOff, RotateCcw, XCircle } from "lucide-react";
import { ClaimStatusPill, ClaimVerdictPill } from "@/components/orders/order-badges";
import { SignalList } from "@/components/result/signal-list";
import { ErrorStateCard, InlineErrorNotice, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { formatApiErrorDisplay, isMockApi } from "@/lib/api/client";
import type { SellerDecision } from "@/lib/api/types";
import { useClaim } from "@/lib/claim-store";
import { findOrderFromList, formatVnd, getOrderImageSrc } from "@/lib/orders";

export function RefundInbox({
  scope,
  preferredOrderId,
}: {
  scope: "seller" | "all";
  preferredOrderId?: string;
}) {
  const {
    currentUser,
    orders,
    claims,
    claimsLoading,
    claimsError,
    refreshClaims,
    decideClaim,
  } = useClaim();
  const [selectedClaimId, setSelectedClaimId] = useState<string>("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState<{
    message: string;
    requestId?: string;
  } | null>(null);

  const visibleClaims = useMemo(() => {
    const list = claims.filter((claim) => {
      if (scope === "all") return true;
      const order = findOrderFromList(orders, claim.orderId);
      if (!order || !currentUser) return false;
      return order.sellerId === currentUser.id || order.shop === currentUser.shopName;
    });

    return [...list].sort((a, b) => {
      if (a.sellerDecision === "pending" && b.sellerDecision !== "pending") return -1;
      if (a.sellerDecision !== "pending" && b.sellerDecision === "pending") return 1;
      return Date.parse(b.submittedAt) - Date.parse(a.submittedAt);
    });
  }, [claims, scope, orders, currentUser]);

  const activeClaim =
    visibleClaims.find((c) => c.claimId === selectedClaimId) ??
    (preferredOrderId ? visibleClaims.find((c) => c.orderId === preferredOrderId) : undefined) ??
    visibleClaims[0] ??
    null;

  async function handleDecision(decision: Exclude<SellerDecision, "pending">, note: string) {
    if (!activeClaim || submittingDecision) return;
    setDecisionError(null);
    setSubmittingDecision(true);
    try {
      await decideClaim(activeClaim.claimId, decision, note);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể cập nhật quyết định hoàn tiền");
      setDecisionError({ message: info.message, requestId: info.requestId });
    } finally {
      setSubmittingDecision(false);
    }
  }

  if (claimsLoading && visibleClaims.length === 0) {
    return <LoadingStateCard label="Đang tải danh sách khiếu nại hoàn tiền…" />;
  }

  if (claimsError && visibleClaims.length === 0) {
    return (
      <ErrorStateCard
        error={claimsError}
        fallback="Không tải được danh sách khiếu nại hoàn tiền"
        onRetry={() => void refreshClaims()}
      />
    );
  }

  if (visibleClaims.length === 0) {
    return (
      <div className="rounded-xl border border-ink-900/8 bg-white px-6 py-14 text-center dark:border-white/10 dark:bg-zinc-900">
        <p className="text-sm font-medium text-ink-900 dark:text-zinc-100">
          Chưa có yêu cầu hoàn tiền nào
        </p>
        <p className="mt-1 text-xs text-ink-500 dark:text-zinc-400">
          Khi Người mua hoàn tất chụp 3 ảnh CAPTCHA ở đơn Đã giao, kết quả thẩm định AI sẽ hiện ở
          đây
        </p>
      </div>
    );
  }

  const activeOrder = activeClaim ? findOrderFromList(orders, activeClaim.orderId) : undefined;
  const noteValue = activeClaim
    ? (replyDrafts[activeClaim.claimId] ??
      activeClaim.sellerNote ??
      activeClaim.result?.suggested_reply ??
      "")
    : "";

  return (
    <div className="flex flex-col gap-4">
      {claimsError ? (
        <InlineErrorNotice
          {...formatApiErrorDisplay(claimsError)}
          onRetry={() => void refreshClaims()}
        />
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Danh sách yêu cầu hoàn tiền bên trái */}
        <ul className="flex flex-col gap-2.5 lg:col-span-5">
          {visibleClaims.map((claim) => {
            const order = findOrderFromList(orders, claim.orderId);
            const selected = activeClaim?.claimId === claim.claimId;
            return (
              <li key={claim.claimId}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClaimId(claim.claimId);
                    setDecisionError(null);
                  }}
                  className={`w-full rounded-xl border bg-white p-3.5 text-left transition-colors dark:bg-zinc-900 ${
                    selected
                      ? "border-captcha ring-1 ring-captcha dark:border-blue-400 dark:ring-blue-400"
                      : "border-ink-900/8 hover:border-ink-900/20 dark:border-white/10 dark:hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-900 dark:text-zinc-100">
                      {claim.orderId}
                    </span>
                    <ClaimStatusPill status={claim.status} decision={claim.sellerDecision} />
                  </div>

                  <div className="mt-2.5 flex items-start gap-3">
                    {order ? (
                      <ProductThumb
                        category={order.category}
                        imageUrl={getOrderImageSrc(order)}
                        alt={order.product}
                        size={44}
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                        {order?.product ?? "Đơn hàng"}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-500 dark:text-zinc-400">
                        Khách: {claim.buyerName} · {order ? formatVnd(order.totalPrice) : ""}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-ink-900/6 pt-2 dark:border-white/10">
                    {claim.result ? (
                      <>
                        <ClaimVerdictPill verdict={claim.result.verdict} />
                        <span className="font-mono text-xs font-semibold text-ink-800 dark:text-zinc-200">
                          {claim.result.score}/100
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-ink-500 dark:text-zinc-400">
                        {claim.status === "processing" ? "AI đang phân tích…" : "Chưa có điểm AI"}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Chi tiết đối chiếu AI & Quyết định hoàn tiền bên phải */}
        {activeClaim ? (
          <section className="flex flex-col gap-4 rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 lg:col-span-7 dark:border-white/10 dark:bg-zinc-900">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-900/6 pb-3.5 dark:border-white/10">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-ink-950 dark:text-zinc-50">
                    Khiếu nại đơn <span className="font-mono">{activeClaim.orderId}</span>
                  </h3>
                  {activeClaim.result ? (
                    <ClaimVerdictPill verdict={activeClaim.result.verdict} />
                  ) : null}
                  <ClaimStatusPill status={activeClaim.status} decision={activeClaim.sellerDecision} />
                </div>
                <p className="mt-1 text-xs text-ink-500 dark:text-zinc-400">
                  Mã hồ sơ: <span className="font-mono">{activeClaim.claimId}</span> · Người mua:{" "}
                  {activeClaim.buyerName} · Gửi lúc{" "}
                  {new Date(activeClaim.submittedAt).toLocaleString("vi-VN")}
                </p>
              </div>
              {activeClaim.result ? (
                <div className="text-right">
                  <p className="font-mono text-2xl font-bold text-ink-950 dark:text-zinc-50">
                    {activeClaim.result.score}
                    <span className="text-sm font-normal text-ink-400 dark:text-zinc-400">
                      /100
                    </span>
                  </p>
                  <p className="text-[11px] text-ink-500 dark:text-zinc-400">Điểm tin cậy AI</p>
                </div>
              ) : null}
            </div>

            {activeOrder ? (
              <div className="flex items-center gap-3 rounded-lg border border-ink-900/8 bg-ink-50/70 p-2.5 dark:border-white/10 dark:bg-zinc-800/70">
                <ProductThumb
                  category={activeOrder.category}
                  imageUrl={getOrderImageSrc(activeOrder)}
                  alt={activeOrder.product}
                  size={44}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-ink-900 dark:text-zinc-100">
                    {activeOrder.product}
                  </p>
                  <p className="truncate text-[11px] text-ink-500 dark:text-zinc-400">
                    {activeOrder.variant} · {formatVnd(activeOrder.totalPrice)}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="rounded-lg bg-ink-50 p-3 text-xs leading-relaxed text-ink-700 dark:bg-zinc-800/80 dark:text-zinc-200">
              <p className="font-semibold text-ink-900 dark:text-zinc-100">
                Mô tả lỗi từ khách hàng:
              </p>
              <p className="mt-1">{activeClaim.description || "Không có ghi chú thêm"}</p>
            </div>

            {/* 3 ảnh CAPTCHA khách chụp */}
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-500 dark:text-zinc-400">
                Bộ ảnh CAPTCHA khách đã chụp
              </p>
              {activeClaim.evidencePhotos.length > 0 ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {activeClaim.evidencePhotos.map((item, idx) => (
                    <figure
                      key={`${item.capturedAt}-${idx}`}
                      className="relative aspect-square overflow-hidden rounded-lg border border-ink-900/10 bg-ink-100 dark:border-white/15 dark:bg-zinc-800"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh chụp CAPTCHA */}
                      <img
                        src={item.url}
                        alt={item.label}
                        className="h-full w-full object-cover"
                      />
                      <figcaption className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-2 py-1 text-[10px] text-white">
                        {idx + 1}. {item.label}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-dashed border-ink-300 bg-ink-50 p-3 text-xs text-ink-500 dark:border-white/20 dark:bg-zinc-800/80 dark:text-zinc-300">
                  <ImageOff size={15} />
                  {isMockApi
                    ? "Đơn mẫu khởi tạo chưa kèm tệp ảnh chụp thực tế. Thực hiện luồng CAPTCHA từ tài khoản Người mua để xem 3 ảnh trực tiếp tại đây."
                    : "Chưa có ảnh bằng chứng kèm theo hồ sơ này."}
                </div>
              )}
            </div>

            {/* 5 tín hiệu AI */}
            {activeClaim.result ? (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wider text-ink-500 dark:text-zinc-400">
                  Phân tích 5 tín hiệu AI ({activeClaim.result.summary})
                </p>
                <SignalList signals={activeClaim.result.signals} />
              </div>
            ) : (
              <LoadingStateCard label="Hệ thống đang phân tích ảnh. Bạn có thể làm mới sau giây lát…" />
            )}

            {/* Phản hồi & Duyệt quyết định: chỉ khi khiếu nại đang chờ duyệt (backend trả 409 nếu khác) */}
            {activeClaim.status !== "pending_review" ? (
              <div className="rounded-xl border border-ink-900/10 bg-ink-50 p-3.5 text-xs leading-relaxed text-ink-700 dark:border-white/10 dark:bg-zinc-800/70 dark:text-zinc-300">
                {activeClaim.status === "failed"
                  ? "AI chưa thẩm định được bộ ảnh này. Người mua cần lấy thử thách mới và gửi lại, shop chưa cần quyết định."
                  : `Khiếu nại đã được xử lý${activeClaim.sellerNote ? `: ${activeClaim.sellerNote}` : ""}.`}
              </div>
            ) : (
            <div className="rounded-xl border border-ink-900/10 bg-ink-50 p-3.5 dark:border-white/10 dark:bg-zinc-800/70">
              <label
                htmlFor="seller-reply"
                className="block text-xs font-medium text-ink-800 dark:text-zinc-200"
              >
                Lời nhắn phản hồi gửi Người mua
              </label>
              <textarea
                id="seller-reply"
                rows={3}
                value={noteValue}
                onChange={(e) =>
                  setReplyDrafts((prev) => ({
                    ...prev,
                    [activeClaim.claimId]: e.target.value,
                  }))
                }
                className="mt-1.5 w-full resize-none rounded-lg border border-ink-900/12 bg-white p-2.5 text-xs leading-relaxed text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
              />

              {decisionError ? (
                <div className="mt-2.5">
                  <InlineErrorNotice
                    message={decisionError.message}
                    requestId={decisionError.requestId}
                  />
                </div>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  disabled={submittingDecision}
                  onClick={() => void handleDecision("approved", noteValue)}
                  className="flex-1"
                >
                  <CheckCircle2 size={15} />
                  Duyệt hoàn tiền
                </Button>
                <Button
                  variant="secondary"
                  disabled={submittingDecision}
                  onClick={() => void handleDecision("retake_requested", noteValue)}
                  className="flex-1"
                >
                  <RotateCcw size={15} />
                  Yêu cầu chụp lại
                </Button>
                <Button
                  variant="secondary"
                  disabled={submittingDecision}
                  onClick={() => void handleDecision("rejected", noteValue)}
                  className="flex-1 text-bad hover:bg-bad-soft dark:text-red-400 dark:hover:bg-red-950/60"
                >
                  <XCircle size={15} />
                  Từ chối hoàn
                </Button>
              </div>
            </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
