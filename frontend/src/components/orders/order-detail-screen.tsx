"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  HelpCircle,
  MapPin,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { ErrorStateCard, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button, LinkButton } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { isMockApi } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { getLatestClaimForOrder, useClaim } from "@/lib/claim-store";
import {
  ORDER_STATUS_LABEL,
  findOrderFromList,
  formatVnd,
  getOrderImageSrc,
} from "@/lib/orders";
import { ClaimVerdictPill, SellerDecisionPill, ShopBadgeTag } from "./order-badges";

export function OrderDetailScreen({ orderId }: { orderId: string }) {
  const router = useRouter();
  const {
    currentUser,
    authChecked,
    orders,
    ordersLoading,
    claims,
    fetchOrderById,
  } = useClaim();
  const order = findOrderFromList(orders, orderId);

  const [copiedId, setCopiedId] = useState(false);
  const [addedCart, setAddedCart] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [supportNote, setSupportNote] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<{ id: string; err: unknown } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (authChecked && !currentUser) {
      router.replace("/");
    }
  }, [authChecked, currentUser, router]);

  useEffect(() => {
    if (isMockApi || !authChecked || !currentUser || order) return;
    const controller = new AbortController();
    fetchOrderById(orderId, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) setDetailError(null);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.code === "request_aborted") return;
        if (!controller.signal.aborted) setDetailError({ id: orderId, err });
      });
    return () => {
      controller.abort();
    };
  }, [authChecked, currentUser, order, orderId, retryCount, fetchOrderById]);

  const activeDetailError = detailError?.id === orderId ? detailError.err : null;

  if (!authChecked || !currentUser) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4">
          <LoadingStateCard
            label={authChecked ? "Đang chuyển về trang đăng nhập…" : "Đang kiểm tra phiên đăng nhập…"}
          />
        </main>
      </div>
    );
  }

  if (!order) {
    const isLoadingOrder = !isMockApi && !activeDetailError && (ordersLoading || detailError?.id !== orderId);
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 px-4">
          {isLoadingOrder ? (
            <LoadingStateCard label={`Đang tải chi tiết đơn ${orderId}…`} />
          ) : activeDetailError ? (
            <div className="w-full space-y-4">
              <ErrorStateCard
                error={activeDetailError}
                fallback="Không tìm thấy đơn hàng này hoặc bạn không có quyền xem"
                onRetry={() => {
                  setDetailError(null);
                  setRetryCount((n) => n + 1);
                }}
              />
              <div className="flex justify-center">
                <LinkButton href="/don-hang" variant="secondary">
                  Quay lại danh sách đơn hàng
                </LinkButton>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <p className="text-sm text-ink-600 dark:text-zinc-300">
                Không tìm thấy đơn hàng có mã {orderId}
              </p>
              <div className="mt-3">
                <LinkButton href="/don-hang">Quay lại danh sách đơn hàng</LinkButton>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  const claim = getLatestClaimForOrder(claims, order.id);
  const canRequestRefund = order.canRefund && order.status === "delivered";

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(order!.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  }

  function handleAddCart() {
    setAddedCart(true);
    setTimeout(() => setAddedCart(false), 2000);
  }

  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-ink-50 dark:bg-zinc-950">
      <WorkspaceHeader />

      {/* Dải điều hướng & trạng thái đơn hàng */}
      <div className="border-b border-emerald-200/70 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/35">
        <div className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-10 xl:px-14">
          <div className="flex items-center gap-2.5">
            <Link
              href="/don-hang"
              aria-label="Quay lại danh sách đơn"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-ink-800 shadow-2xs hover:bg-ink-100 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <ArrowLeft size={16} strokeWidth={1.8} />
            </Link>
            <div>
              <h1 className="text-sm font-semibold text-ink-950 sm:text-base dark:text-zinc-50">
                {ORDER_STATUS_LABEL[order.status]}
              </h1>
              <p className="text-xs text-ink-700 dark:text-zinc-300">
                {order.status === "delivered" && order.returnDeadline ? (
                  <>
                    Đã giao vào{" "}
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {order.deliveredOn}
                    </span>
                    . Yêu cầu hoàn tiền đến{" "}
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {order.returnDeadline}
                    </span>
                  </>
                ) : (
                  order.logisticsNote
                )}
              </p>
            </div>
          </div>

          <span className="font-mono text-xs font-medium text-ink-700 dark:text-zinc-300">
            Mã đơn: {order.id}
          </span>
        </div>
      </div>

      <main className="w-full flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pb-14 xl:px-14">
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Cột trái (7/12): Vận chuyển + Sản phẩm + Chính sách */}
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
            <section className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
              <div className="flex items-start gap-3 rounded-lg bg-ink-50 px-3.5 py-3 dark:bg-zinc-800/80">
                <Truck
                  size={18}
                  strokeWidth={1.6}
                  className="mt-0.5 shrink-0 text-ink-600 dark:text-zinc-400"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                    {order.logisticsTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-600 dark:text-zinc-300">
                    {order.logisticsNote}
                  </p>
                </div>
              </div>

              {order.recipient ? (
                <div className="mt-4 flex items-start gap-3">
                  <MapPin
                    size={17}
                    strokeWidth={1.6}
                    className="mt-0.5 shrink-0 text-ink-500 dark:text-zinc-400"
                  />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium text-ink-900 dark:text-zinc-100">
                      {order.recipient.name}{" "}
                      <span className="font-normal text-ink-500 dark:text-zinc-400">
                        {order.recipient.phone}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-500 dark:text-zinc-400">
                      {order.recipient.address}
                    </p>
                  </div>
                </div>
              ) : null}
            </section>

            <section className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2 border-b border-ink-900/6 pb-3 dark:border-white/10">
                <div className="flex min-w-0 items-center gap-2">
                  <ShopBadgeTag badge={order.shopBadge} />
                  <span className="truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                    {order.shop}
                  </span>
                </div>
                <Link
                  href={`/don-hang?q=${encodeURIComponent(order.shop)}`}
                  className="inline-flex items-center gap-1 text-xs text-ink-500 hover:text-ink-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  Lướt xem cửa hàng
                  <ChevronRight size={14} strokeWidth={1.75} />
                </Link>
              </div>

              <div className="mt-4 flex items-start gap-3.5">
                <ProductThumb
                  category={order.category}
                  imageUrl={getOrderImageSrc(order)}
                  alt={order.product}
                  size={76}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-ink-900 sm:text-base dark:text-zinc-100">
                      {order.product}
                    </p>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-medium tabular-nums text-ink-900 dark:text-zinc-100">
                        {formatVnd(order.price)}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-ink-400 dark:text-zinc-400">
                        x{order.quantity}
                      </p>
                    </div>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">{order.variant}</p>
                  {order.description ? (
                    <p className="mt-2 text-xs leading-relaxed text-ink-600 dark:text-zinc-300">
                      {order.description}
                    </p>
                  ) : null}
                  {order.imageUrls && order.imageUrls.length > 1 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {order.imageUrls.slice(0, 3).map((src, idx) => (
                        <span
                          key={`${src}-${idx}`}
                          className="h-14 w-14 overflow-hidden rounded-lg border border-ink-900/10 bg-ink-100 dark:border-white/15 dark:bg-zinc-800"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh gốc từ shop */}
                          <img
                            src={src}
                            alt={`${order.product} - ảnh ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {order.policies.map((policy) => (
                      <span
                        key={policy}
                        className="rounded border border-ink-900/10 bg-ink-50 px-1.5 py-0.5 text-[11px] text-ink-600 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        {policy}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-ink-900/6 pt-3 dark:border-white/10">
                {canRequestRefund ? (
                  <LinkButton href={`/khieu-nai?order=${order.id}`} variant="secondary">
                    Yêu cầu hoàn tiền
                  </LinkButton>
                ) : order.status === "return_review" ? (
                  <LinkButton href={`/khieu-nai?order=${order.id}`} variant="secondary">
                    Chụp lại ảnh xác thực
                  </LinkButton>
                ) : null}

                <Button variant="secondary" onClick={handleAddCart}>
                  {addedCart ? (
                    <>
                      <Check size={15} strokeWidth={2} className="text-good" />
                      Đã thêm vào giỏ
                    </>
                  ) : (
                    <>
                      <ShoppingCart size={15} strokeWidth={1.75} />
                      Thêm vào giỏ
                    </>
                  )}
                </Button>
              </div>
            </section>

            <section className="divide-y divide-ink-900/6 rounded-xl border border-ink-900/8 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setShowPolicy((prev) => !prev)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm text-ink-900 hover:bg-ink-50 dark:text-zinc-100 dark:hover:bg-zinc-800/60"
              >
                <ShieldCheck size={17} strokeWidth={1.6} className="shrink-0 text-accent" />
                <span className="flex-1">Xác thực ảnh chống gian lận khi hoàn hàng</span>
                <ChevronDown
                  size={16}
                  strokeWidth={1.75}
                  className={`text-ink-400 transition-transform dark:text-zinc-400 ${showPolicy ? "rotate-180" : ""}`}
                />
              </button>
              {showPolicy ? (
                <div className="bg-ink-50/70 px-4 py-3 text-xs leading-relaxed text-ink-600 dark:bg-zinc-800/80 dark:text-zinc-300">
                  Khi bấm yêu cầu hoàn tiền, hệ thống phát thử thách CAPTCHA gồm 3 ảnh chụp trực
                  tiếp trong 120 giây (chỗ bị lỗi, cử chỉ tay ngẫu nhiên và góc chụp kèm mã). Dữ
                  liệu AI phân tích sẽ được gửi sang Người bán để duyệt hoàn tiền nhanh.
                </div>
              ) : null}

              <button
                type="button"
                onClick={() =>
                  setSupportNote(`Đã tạo bản ghi biên nhận cho đơn ${order.id} (dữ liệu mô phỏng)`)
                }
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm text-ink-900 hover:bg-ink-50 dark:text-zinc-100 dark:hover:bg-zinc-800/60"
              >
                <FileText
                  size={17}
                  strokeWidth={1.6}
                  className="shrink-0 text-ink-500 dark:text-zinc-400"
                />
                <span className="flex-1">Biên nhận đơn hàng</span>
                <ChevronRight
                  size={16}
                  strokeWidth={1.75}
                  className="text-ink-400 dark:text-zinc-400"
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  setSupportNote(`Kênh nhắn tin với ${order.shop} đang hoạt động ở chế độ mô phỏng`)
                }
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm text-ink-900 hover:bg-ink-50 dark:text-zinc-100 dark:hover:bg-zinc-800/60"
              >
                <MessageSquare
                  size={17}
                  strokeWidth={1.6}
                  className="shrink-0 text-ink-500 dark:text-zinc-400"
                />
                <span className="flex-1">Liên hệ với người bán</span>
                <ChevronRight
                  size={16}
                  strokeWidth={1.75}
                  className="text-ink-400 dark:text-zinc-400"
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  setSupportNote("Trung tâm hỗ trợ xử lý tranh chấp hỗ trợ 24/7 trong thời hạn đổi trả")
                }
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm text-ink-900 hover:bg-ink-50 dark:text-zinc-100 dark:hover:bg-zinc-800/60"
              >
                <HelpCircle
                  size={17}
                  strokeWidth={1.6}
                  className="shrink-0 text-ink-500 dark:text-zinc-400"
                />
                <span className="flex-1">Trung tâm hỗ trợ hoàn tiền</span>
                <ChevronRight
                  size={16}
                  strokeWidth={1.75}
                  className="text-ink-400 dark:text-zinc-400"
                />
              </button>
            </section>

            {supportNote ? (
              <p className="rounded-xl border border-ink-900/10 bg-white px-4 py-3 text-xs text-ink-700 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200">
                {supportNote}
              </p>
            ) : null}
          </div>

          {/* Cột phải (5/12): Trạng thái khiếu nại + Thanh toán */}
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
            {claim ? (
              <section className="rounded-xl border border-ink-900/10 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {claim.result ? <ClaimVerdictPill verdict={claim.result.verdict} /> : null}
                    <SellerDecisionPill decision={claim.sellerDecision} />
                  </div>
                  {claim.result ? (
                    <span className="font-mono text-sm font-semibold text-ink-900 dark:text-zinc-100">
                      {claim.result.score}/100
                    </span>
                  ) : null}
                </div>

                <p className="mt-3 text-sm font-medium text-ink-900 dark:text-zinc-100">
                  {claim.result?.summary ?? "Đang phân tích bộ ảnh xác thực…"}
                </p>
                {claim.result?.explanation ? (
                  <p className="mt-1 text-xs leading-relaxed text-ink-600 dark:text-zinc-300">
                    {claim.result.explanation}
                  </p>
                ) : null}

                {claim.sellerNote ? (
                  <div className="mt-3 rounded-lg border border-ink-900/8 bg-ink-50 p-3 text-xs text-ink-700 dark:border-white/10 dark:bg-zinc-800/80 dark:text-zinc-200">
                    <p className="font-medium text-ink-900 dark:text-zinc-100">
                      Phản hồi từ {order.shop}:
                    </p>
                    <p className="mt-1 leading-relaxed">{claim.sellerNote}</p>
                  </div>
                ) : null}

                {claim.evidencePhotos.length > 0 ? (
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {claim.evidencePhotos.map((item, idx) => (
                      <div
                        key={`${item.capturedAt}-${idx}`}
                        className="relative aspect-square overflow-hidden rounded border border-ink-900/10 bg-ink-100 dark:border-white/15 dark:bg-zinc-800"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh thumbnail đã lưu */}
                        <img
                          src={item.url}
                          alt={item.label}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1.5 py-0.5 text-[10px] text-white">
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  <LinkButton
                    href={`/khieu-nai/ket-qua?claim=${encodeURIComponent(claim.claimId)}`}
                    className="flex-1"
                  >
                    Báo cáo AI chi tiết
                  </LinkButton>
                  {claim.sellerDecision !== "approved" ? (
                    <LinkButton
                      href={`/khieu-nai?order=${order.id}`}
                      variant="secondary"
                      className="flex-1"
                    >
                      <RotateCcw size={14} strokeWidth={1.75} />
                      Chụp lại CAPTCHA
                    </LinkButton>
                  ) : null}
                </div>
              </section>
            ) : null}

            <section className="rounded-xl border border-ink-900/8 bg-white p-4 text-sm sm:p-5 dark:border-white/10 dark:bg-zinc-900">
              <h2 className="mb-2 text-sm font-medium text-ink-900 dark:text-zinc-100">
                Thông tin đơn hàng
              </h2>
              <div className="flex items-center justify-between gap-2 py-1.5">
                <span className="text-ink-500 dark:text-zinc-400">Số đơn hàng</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-ink-900 dark:text-zinc-100">{order.id}</span>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    aria-label="Sao chép mã đơn hàng"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-ink-600 hover:bg-ink-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    {copiedId ? (
                      <>
                        <Check size={13} strokeWidth={2} className="text-good" />
                        Đã chép
                      </>
                    ) : (
                      <Copy size={13} strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5">
                <span className="text-ink-500 dark:text-zinc-400">Ngày đặt hàng</span>
                <span className="font-mono text-xs text-ink-700 dark:text-zinc-300">
                  {order.orderedOn}
                </span>
              </div>
              {order.paymentMethod ? (
                <div className="flex items-center justify-between gap-2 py-1.5">
                  <span className="text-ink-500 dark:text-zinc-400">Phương thức thanh toán</span>
                  <span className="text-ink-900 dark:text-zinc-200">{order.paymentMethod}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2 py-1.5">
                <span className="text-ink-500 dark:text-zinc-400">Phí vận chuyển</span>
                <span className="tabular-nums text-ink-900 dark:text-zinc-200">
                  {order.shippingFee === 0 ? "Miễn phí" : formatVnd(order.shippingFee)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-ink-900/6 pt-3 dark:border-white/10">
                <span className="font-medium text-ink-900 dark:text-zinc-100">Tổng thanh toán</span>
                <span className="text-base font-semibold tabular-nums text-ink-900 dark:text-zinc-50">
                  {formatVnd(order.totalPrice)}
                </span>
              </div>

              <div className="mt-4 hidden gap-2 lg:flex">
                <LinkButton href="/don-hang" variant="secondary" size="lg" className="flex-1">
                  Danh sách đơn
                </LinkButton>
                {canRequestRefund ? (
                  <LinkButton href={`/khieu-nai?order=${order.id}`} size="lg" className="flex-[1.4]">
                    Yêu cầu trả hàng / hoàn tiền
                  </LinkButton>
                ) : null}
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Thanh hành động cố định dưới cùng trên điện thoại */}
      <footer className="sticky bottom-0 z-10 border-t border-ink-900/8 bg-white/95 backdrop-blur lg:hidden dark:border-white/10 dark:bg-zinc-950/90">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3">
          <LinkButton href="/don-hang" variant="secondary" size="lg" className="flex-1">
            Danh sách đơn
          </LinkButton>

          {claim ? (
            <LinkButton
              href={`/khieu-nai/ket-qua?claim=${encodeURIComponent(claim.claimId)}`}
              size="lg"
              className="flex-[1.5]"
            >
              Xem kết quả xác thực
            </LinkButton>
          ) : canRequestRefund || order.status === "return_review" ? (
            <LinkButton href={`/khieu-nai?order=${order.id}`} size="lg" className="flex-[1.5]">
              Yêu cầu trả hàng / hoàn tiền
            </LinkButton>
          ) : (
            <Button size="lg" className="flex-[1.5]" onClick={handleAddCart}>
              {addedCart ? "Đã thêm vào giỏ" : "Mua lại"}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
