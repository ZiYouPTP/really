"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Clock, ShieldCheck } from "lucide-react";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { ErrorStateCard, InlineErrorNotice, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { formatApiErrorDisplay, isMockApi } from "@/lib/api/client";
import { createChallenge } from "@/lib/api/verification-api";
import { useClaim } from "@/lib/claim-store";
import { formatVnd, getOrderImageSrc, getOrderReturnIssues } from "@/lib/orders";

export function NewClaimScreen({ initialOrderId }: { initialOrderId?: string }) {
  const router = useRouter();
  const {
    startClaim,
    orders,
    ordersLoading,
    ordersError,
    refreshOrders,
    currentUser,
    authChecked,
  } = useClaim();

  useEffect(() => {
    if (authChecked && !currentUser) {
      router.replace("/");
    }
  }, [authChecked, currentUser, router]);

  const eligibleOrders = useMemo(() => {
    const buyerVisible =
      !currentUser || currentUser.role === "admin"
        ? orders
        : orders.filter((o) => o.buyerId === "*" || o.buyerId === currentUser.id);
    return buyerVisible.filter(
      (o) => o.canRefund || o.status === "delivered" || o.status === "return_review",
    );
  }, [orders, currentUser]);

  const [selectedOrderId, setSelectedOrderId] = useState(initialOrderId ?? "");
  const [selectedIssues, setSelectedIssues] = useState<string[]>([]);
  const [extraNote, setExtraNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  const activeOrder =
    eligibleOrders.find((o) => o.id === (selectedOrderId || initialOrderId)) ?? eligibleOrders[0];
  const activeOrderId = activeOrder?.id ?? "";
  const availableIssues = useMemo(
    () => (activeOrder ? getOrderReturnIssues(activeOrder) : []),
    [activeOrder],
  );
  const effectiveSelectedIssues = selectedIssues.filter((item) =>
    availableIssues.includes(item),
  );
  const canStart =
    Boolean(activeOrderId) && effectiveSelectedIssues.length > 0 && !loading;

  function selectOrder(nextId: string) {
    setSelectedOrderId(nextId);
    const nextOrder = eligibleOrders.find((o) => o.id === nextId);
    if (nextOrder) {
      const nextAllowed = getOrderReturnIssues(nextOrder);
      setSelectedIssues((prev) => prev.filter((item) => nextAllowed.includes(item)));
    }
  }

  function toggleIssue(issue: string) {
    setSelectedIssues((prev) =>
      prev.includes(issue) ? prev.filter((item) => item !== issue) : [...prev, issue],
    );
  }

  async function handleStart() {
    if (!activeOrderId || effectiveSelectedIssues.length === 0) return;
    setLoading(true);
    setError(null);
    const trimmedNote = extraNote.trim();
    const combinedDescription = trimmedNote
      ? `${effectiveSelectedIssues.join(", ")} — ${trimmedNote}`
      : effectiveSelectedIssues.join(", ");

    try {
      const challenge = await createChallenge(activeOrderId);
      startClaim(activeOrderId, combinedDescription, challenge);
      router.push("/khieu-nai/chup");
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không tạo được thử thách. Thử lại sau");
      setError({ message: info.message, requestId: info.requestId });
      setLoading(false);
    }
  }

  if (!authChecked || !currentUser) {
    return (
      <div className="bg-editorial-grid flex min-h-dvh flex-col">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-6">
          <LoadingStateCard
            label={authChecked ? "Đang chuyển về trang đăng nhập…" : "Đang kiểm tra phiên đăng nhập…"}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="bg-editorial-grid flex min-h-dvh flex-col overflow-x-hidden">
      <WorkspaceHeader />

      <main className="flex w-full flex-1 flex-col px-4 pb-12 pt-6 sm:px-6 lg:px-10 xl:px-14">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link
              href={activeOrderId ? `/don-hang/${activeOrderId}` : "/don-hang"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-ink-700 hover:bg-ink-100 dark:border dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              aria-label="Quay lại"
            >
              <ArrowLeft size={16} strokeWidth={1.8} />
            </Link>
            <h1 className="text-base font-semibold text-ink-950 sm:text-lg dark:text-zinc-50">
              Yêu cầu trả hàng / hoàn tiền
            </h1>
          </div>
          <Link
            href="/don-hang"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-700 hover:text-ink-950 hover:underline dark:text-zinc-300 dark:hover:text-zinc-50"
          >
            Quản lý đơn hàng
            <ChevronRight size={14} strokeWidth={1.75} />
          </Link>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Cột trái: Chọn đơn hàng */}
          <fieldset className="min-w-0 rounded-2xl border border-ink-900/8 bg-white p-4 shadow-2xs sm:p-5 lg:col-span-6 dark:border-white/10 dark:bg-zinc-900">
            <legend className="px-1 text-sm font-medium text-ink-900 dark:text-zinc-100">
              Chọn đơn hàng cần hoàn tiền
            </legend>
            {ordersLoading && eligibleOrders.length === 0 ? (
              <div className="mt-3">
                <LoadingStateCard label="Đang tải danh sách đơn hàng…" />
              </div>
            ) : ordersError && eligibleOrders.length === 0 ? (
              <div className="mt-3">
                <ErrorStateCard
                  error={ordersError}
                  fallback="Không tải được đơn hàng đủ điều kiện"
                  onRetry={() => void refreshOrders()}
                />
              </div>
            ) : eligibleOrders.length === 0 ? (
              <div className="mt-3 rounded-lg bg-ink-50 p-4 text-center text-xs text-ink-600 dark:bg-zinc-800 dark:text-zinc-300">
                {isMockApi
                  ? "Chưa có đơn hàng nào ở trạng thái Đã giao để yêu cầu hoàn tiền. Hãy chuyển trạng thái một đơn sang “Đã giao” ở trang Admin Demo."
                  : "Chưa có đơn hàng nào ở trạng thái Đã giao để yêu cầu hoàn tiền."}
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2.5">
                {eligibleOrders.map((order) => {
                  const selected = order.id === activeOrderId;
                  return (
                    <label
                      key={order.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-white p-3 transition-colors dark:bg-zinc-900/70 ${
                        selected
                          ? "border-ink-950 ring-1 ring-ink-950 dark:border-zinc-100 dark:ring-zinc-100"
                          : "border-ink-900/8 hover:border-ink-900/20 dark:border-white/10 dark:hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name="order"
                        value={order.id}
                        checked={selected}
                        onChange={() => selectOrder(order.id)}
                        className="sr-only"
                      />
                      <ProductThumb
                        category={order.category}
                        imageUrl={getOrderImageSrc(order)}
                        alt={order.product}
                        size={52}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                          {order.product}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink-500 dark:text-zinc-400">
                          {order.shop} · {order.variant}
                        </span>
                        <span className="mt-1 block text-xs text-ink-500 dark:text-zinc-400">
                          <span className="font-mono">{order.id}</span>
                          {order.deliveredOn ? ` · giao ${order.deliveredOn}` : ""}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-2">
                        <span className="text-sm tabular-nums text-ink-900 dark:text-zinc-100">
                          {formatVnd(order.totalPrice)}
                        </span>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                            selected
                              ? "border-ink-950 bg-ink-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                              : "border-ink-300 dark:border-zinc-600"
                          }`}
                        >
                          {selected ? <Check size={12} strokeWidth={2.5} /> : null}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          {/* Cột phải: Tình trạng lỗi được cấu hình theo từng đơn + Ghi chú thêm */}
          <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-ink-900/8 bg-white p-4 shadow-2xs sm:p-5 lg:col-span-6 dark:border-white/10 dark:bg-zinc-900">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                  Chọn tình trạng lỗi
                </span>
                <span className="text-xs text-ink-500 dark:text-zinc-400">
                  Theo quy định của {activeOrder?.shop ?? "người bán"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {availableIssues.map((issue) => {
                  const active = effectiveSelectedIssues.includes(issue);
                  return (
                    <button
                      key={issue}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleIssue(issue)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                        active
                          ? "border-ink-950 bg-ink-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-ink-900/12 bg-ink-50 text-ink-700 hover:border-ink-900/25 hover:bg-white dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-white/30 dark:hover:bg-zinc-700"
                      }`}
                    >
                      {active ? <Check size={13} strokeWidth={2.5} /> : null}
                      <span>{issue}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="description"
                className="block text-sm font-medium text-ink-900 dark:text-zinc-100"
              >
                Ghi chú thêm{" "}
                <span className="font-normal text-ink-500 dark:text-zinc-400">(tùy chọn)</span>
              </label>
              <textarea
                id="description"
                rows={3}
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder="Ghi thêm chi tiết vị trí lỗi trên sản phẩm nếu cần…"
                className="mt-2 w-full resize-none rounded-xl border border-ink-900/12 bg-white p-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-captcha focus:outline-none focus:ring-4 focus:ring-captcha/10 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
              />
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-captcha/15 bg-captcha-soft/60 p-4 text-sm leading-relaxed text-ink-800 dark:border-blue-800/60 dark:bg-blue-950/35 dark:text-zinc-200">
              <div className="flex items-center gap-2 font-medium text-captcha dark:text-blue-300">
                <ShieldCheck size={17} strokeWidth={1.75} />
                <span>Xác thực CAPTCHA chụp ảnh trực tiếp</span>
              </div>
              <div className="flex gap-2.5 text-xs leading-relaxed text-ink-700 dark:text-zinc-300">
                <Clock
                  size={16}
                  strokeWidth={1.6}
                  className="mt-0.5 shrink-0 text-captcha dark:text-blue-400"
                />
                <p>
                  Hệ thống cấp ngẫu nhiên 3 thử thách nhỏ (chụp chỗ lỗi, cử chỉ tay và góc chụp kèm
                  mã số). Bạn có <span className="font-medium">2 phút</span> chụp liên tiếp để xác
                  minh ảnh chưa qua chỉnh sửa trước khi gửi về Người bán.
                </p>
              </div>
            </div>

            {error ? (
              <InlineErrorNotice message={error.message} requestId={error.requestId} />
            ) : null}

            <div>
              <Button size="lg" className="w-full" disabled={!canStart} onClick={handleStart}>
                {loading ? "Đang tạo thử thách…" : "Bắt đầu thử thách CAPTCHA"}
              </Button>
              {effectiveSelectedIssues.length === 0 ? (
                <p className="mt-2 text-center text-xs text-ink-500 dark:text-zinc-400">
                  Chọn ít nhất 1 tình trạng lỗi ở trên để tiếp tục
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
