"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  PackageCheck,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import { ReallyBanner } from "@/components/brand/really-banner";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { ErrorStateCard, InlineErrorNotice, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button, LinkButton } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { isMockApi, formatApiErrorDisplay } from "@/lib/api/client";
import { getLatestClaimForOrder, useClaim } from "@/lib/claim-store";
import {
  ORDER_STATUS_LABEL,
  formatVnd,
  getOrderImageSrc,
  type Order,
  type OrderStatus,
} from "@/lib/orders";
import {
  ClaimVerdictPill,
  SellerDecisionPill,
  ShopBadgeTag,
  orderStatusTone,
} from "./order-badges";

type FilterTab = "all" | OrderStatus;

const TABS: { id: FilterTab; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "delivered", label: "Đã giao" },
  { id: "shipping", label: "Đang giao" },
  { id: "pending", label: "Chờ xác nhận" },
  { id: "return_review", label: "Hoàn tiền / Trả hàng" },
  { id: "refunded", label: "Đã hoàn tiền" },
  { id: "cancelled", label: "Đã hủy" },
];

export function OrdersScreen({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const {
    currentUser,
    authChecked,
    orders,
    ordersLoading,
    ordersError,
    claims,
    refreshOrders,
  } = useClaim();
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [query, setQuery] = useState(initialQuery);
  const [reorderedId, setReorderedId] = useState<string | null>(null);

  useEffect(() => {
    if (authChecked && !currentUser) {
      router.replace("/");
    }
  }, [authChecked, currentUser, router]);

  const visibleOrders = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === "admin") return orders;
    return orders.filter(
      (order) => order.buyerId === "*" || order.buyerId === currentUser.id,
    );
  }, [orders, currentUser]);

  const tabCounts = useMemo(() => {
    const counts: Record<FilterTab, number> = {
      all: visibleOrders.length,
      pending: 0,
      shipping: 0,
      delivered: 0,
      return_review: 0,
      refunded: 0,
      cancelled: 0,
    };
    for (const order of visibleOrders) {
      counts[order.status] += 1;
    }
    return counts;
  }, [visibleOrders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleOrders.filter((order) => {
      if (activeTab !== "all" && order.status !== activeTab) return false;
      if (!q) return true;
      return (
        order.product.toLowerCase().includes(q) ||
        order.shop.toLowerCase().includes(q) ||
        order.id.toLowerCase().includes(q) ||
        order.variant.toLowerCase().includes(q)
      );
    });
  }, [visibleOrders, activeTab, query]);

  function handleReorder(orderId: string) {
    setReorderedId(orderId);
    setTimeout(() => {
      setReorderedId((prev) => (prev === orderId ? null : prev));
    }, 2000);
  }

  function renderOrderAction(order: Order) {
    const claim = getLatestClaimForOrder(claims, order.id);

    if (claim) {
      const resultHref = `/khieu-nai/ket-qua?claim=${encodeURIComponent(claim.claimId)}`;
      if (
        claim.sellerDecision === "retake_requested" ||
        claim.result?.verdict === "NEED_MORE_EVIDENCE"
      ) {
        return (
          <>
            <LinkButton href={resultHref} variant="secondary">
              Xem kết quả
            </LinkButton>
            <LinkButton href={`/khieu-nai?order=${order.id}`}>
              <RotateCcw size={14} strokeWidth={1.75} />
              Chụp lại CAPTCHA
            </LinkButton>
          </>
        );
      }
      return (
        <LinkButton href={`/don-hang/${order.id}`} variant="secondary">
          Xem trạng thái hoàn tiền
        </LinkButton>
      );
    }

    if (order.status === "delivered" && order.canRefund) {
      return (
        <LinkButton href={`/khieu-nai?order=${order.id}`}>
          Yêu cầu trả hàng / hoàn tiền
        </LinkButton>
      );
    }

    if (order.status === "return_review") {
      return (
        <LinkButton href={`/khieu-nai?order=${order.id}`}>
          Gửi ảnh xác thực
        </LinkButton>
      );
    }

    if (order.status === "cancelled" || order.status === "refunded") {
      return (
        <Button variant="secondary" onClick={() => handleReorder(order.id)}>
          {reorderedId === order.id ? (
            <>
              <Check size={14} strokeWidth={2} className="text-good" />
              Đã thêm vào giỏ
            </>
          ) : (
            "Mua lại"
          )}
        </Button>
      );
    }

    return null;
  }

  if (!authChecked || !currentUser) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink-50 p-6 text-sm text-ink-500 dark:bg-zinc-950 dark:text-zinc-400">
        {authChecked ? "Đang chuyển về trang đăng nhập…" : "Đang kiểm tra phiên đăng nhập…"}
      </div>
    );
  }

  return (
    <div className="bg-editorial-grid flex min-h-dvh flex-col overflow-x-hidden">
      <WorkspaceHeader />

      <main className="flex w-full flex-1 flex-col gap-5 px-4 pb-14 pt-5 sm:px-6 lg:px-10 xl:px-14">
        {/* Dải giới thiệu gọn trên điện thoại (mặc định thu gọn để thấy đơn hàng ngay) */}
        <div className="lg:hidden">
          <ReallyBanner variant="sidebar" defaultOpen={false} />
        </div>

        {/* Bố cục ưu tiên Đơn hàng: cột trái gom REALLY! (mở sẵn mẫu CAPTCHA) + Tài khoản + Bộ lọc */}
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Cột trái (Máy tính) */}
          <aside className="hidden min-w-0 lg:col-span-3 lg:flex lg:flex-col lg:gap-4">
            <ReallyBanner variant="sidebar" defaultOpen />

            <div className="rounded-2xl border border-ink-900/8 bg-white p-4 shadow-2xs dark:border-white/10 dark:bg-zinc-900">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-500 dark:text-zinc-400">
                Tài khoản mua hàng
              </p>
              <p className="mt-2 text-base font-semibold text-ink-900 dark:text-zinc-50">
                {currentUser.name}
              </p>
              <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">{currentUser.email}</p>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-ink-900/6 pt-3 text-center dark:border-white/10">
                <div className="rounded-xl bg-ink-50 p-2.5 dark:bg-zinc-800/80">
                  <p className="font-mono text-lg font-semibold text-ink-900 dark:text-zinc-50">
                    {tabCounts.delivered}
                  </p>
                  <p className="text-[11px] text-ink-500 dark:text-zinc-400">Có thể hoàn</p>
                </div>
                <div className="rounded-xl bg-ink-50 p-2.5 dark:bg-zinc-800/80">
                  <p className="font-mono text-lg font-semibold text-ink-900 dark:text-zinc-50">
                    {tabCounts.return_review + tabCounts.refunded}
                  </p>
                  <p className="text-[11px] text-ink-500 dark:text-zinc-400">Yêu cầu hoàn</p>
                </div>
              </div>
            </div>

            <nav
              aria-label="Lọc trạng thái đơn hàng"
              className="rounded-2xl border border-ink-900/8 bg-white p-2 shadow-2xs dark:border-white/10 dark:bg-zinc-900"
            >
              {TABS.map((tab) => {
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? "bg-ink-950 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-ink-700 hover:bg-ink-50 dark:text-zinc-300 dark:hover:bg-white/10"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-xs ${
                        active ? "text-white/80 dark:text-zinc-600" : "text-ink-400 dark:text-zinc-500"
                      }`}
                    >
                      {tabCounts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="rounded-2xl border border-ink-900/8 bg-white p-4 text-xs leading-relaxed text-ink-600 shadow-2xs dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300">
              <p className="flex items-center gap-1.5 font-medium text-ink-900 dark:text-zinc-100">
                <ShieldCheck size={15} className="text-captcha dark:text-blue-400" />
                Quy trình xác thực hoàn tiền
              </p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>Chọn đơn hàng trạng thái Đã giao</li>
                <li>Hoàn tất 3 ảnh CAPTCHA trực tiếp trong 120 giây</li>
                <li>AI chấm 5 tín hiệu và gửi thẳng tới Người bán duyệt</li>
              </ol>
            </div>
          </aside>

          {/* Cột chính: Tìm kiếm + Tab mobile + Lưới đơn hàng */}
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-9">
            {/* Thanh tìm kiếm & tab ngang cho điện thoại / tablet */}
            <div className="min-w-0 rounded-2xl border border-ink-900/8 bg-white p-3.5 shadow-2xs sm:p-4 dark:border-white/10 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative min-w-0 flex-1 basis-[200px]">
                  <Search
                    size={16}
                    strokeWidth={1.75}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 dark:text-zinc-400"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm kiếm theo tên sản phẩm, shop hoặc mã đơn..."
                    aria-label="Tìm kiếm đơn hàng"
                    className="h-10 w-full rounded-lg border border-ink-900/10 bg-ink-50 pl-9 pr-8 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/25 focus:bg-white focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-white/30 dark:focus:bg-zinc-950"
                  />
                  {query ? (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa"
                      onClick={() => setQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-ink-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                    >
                      <X size={14} strokeWidth={2} />
                    </button>
                  ) : null}
                </div>

                <span className="font-mono text-xs text-ink-500 dark:text-zinc-400">
                  Hiển thị {filteredOrders.length}/{visibleOrders.length} đơn
                </span>
              </div>

              <nav
                aria-label="Trạng thái đơn hàng trên di động"
                className="mt-3 flex w-full gap-4 overflow-x-auto border-t border-ink-900/6 pt-2.5 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden dark:border-white/10"
              >
                {TABS.map((tab) => {
                  const active = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative shrink-0 whitespace-nowrap pb-2 text-sm ${
                        active
                          ? "font-medium text-ink-900 dark:text-zinc-50"
                          : "text-ink-500 dark:text-zinc-400"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="ml-1 font-mono text-xs text-ink-400 dark:text-zinc-500">
                        {tabCounts[tab.id]}
                      </span>
                      {active ? (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-ink-900 dark:bg-zinc-100" />
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </div>

            {ordersError && orders.length > 0 ? (
              <InlineErrorNotice
                {...formatApiErrorDisplay(ordersError)}
                onRetry={() => void refreshOrders()}
              />
            ) : null}

            {ordersLoading && orders.length === 0 ? (
              <LoadingStateCard label="Đang tải danh sách đơn hàng…" />
            ) : ordersError && orders.length === 0 ? (
              <ErrorStateCard
                error={ordersError}
                fallback="Không tải được danh sách đơn hàng"
                onRetry={() => void refreshOrders()}
              />
            ) : filteredOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-ink-900/8 bg-white px-6 py-14 text-center dark:border-white/10 dark:bg-zinc-900">
                <p className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                  Không tìm thấy đơn hàng nào
                </p>
                <p className="text-xs text-ink-500 dark:text-zinc-400">
                  {isMockApi
                    ? "Thử đổi bộ lọc hoặc tạo đơn giả lập từ tài khoản Người bán / Admin Demo"
                    : "Hiện chưa có đơn hàng nào khớp bộ lọc của bạn"}
                </p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setActiveTab("all");
                  }}
                >
                  Xem tất cả đơn hàng
                </Button>
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
                {filteredOrders.map((order) => {
                  const claim = getLatestClaimForOrder(claims, order.id);

                  return (
                    <li
                      key={order.id}
                      className="flex flex-col justify-between rounded-2xl border border-ink-900/9 bg-white p-4 shadow-[0_2px_10px_-6px_rgba(16,16,15,0.08)] transition-all hover:-translate-y-0.5 hover:border-ink-900/18 hover:shadow-[0_14px_28px_-14px_rgba(16,16,15,0.14)] sm:p-5 dark:border-white/10 dark:bg-zinc-900 dark:shadow-[0_4px_20px_-8px_rgba(0,0,0,0.6)] dark:hover:border-white/25"
                    >
                      <div>
                        {/* Đầu thẻ: Shop + Trạng thái */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={`/don-hang/${order.id}`}
                            className="flex min-w-0 items-center gap-2 hover:opacity-80"
                          >
                            <ShopBadgeTag badge={order.shopBadge} />
                            <span className="truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                              {order.shop}
                            </span>
                            <ChevronRight
                              size={14}
                              className="shrink-0 text-ink-400 dark:text-zinc-400"
                            />
                          </Link>

                          <span
                            className={`shrink-0 text-xs font-medium ${orderStatusTone(order.status)}`}
                          >
                            {ORDER_STATUS_LABEL[order.status]}
                          </span>
                        </div>

                        {/* Huy hiệu AI & Phản hồi Người bán nếu có khiếu nại */}
                        {claim ? (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {claim.result ? (
                              <ClaimVerdictPill verdict={claim.result.verdict} />
                            ) : null}
                            <SellerDecisionPill decision={claim.sellerDecision} />
                          </div>
                        ) : null}

                        {/* Hộp trạng thái giao nhận */}
                        <Link
                          href={`/don-hang/${order.id}`}
                          className="mt-3 flex items-center gap-3 rounded-lg bg-ink-50 px-3 py-2.5 transition-colors hover:bg-ink-100/80 dark:bg-zinc-800/80 dark:hover:bg-zinc-800"
                        >
                          {order.status === "delivered" ? (
                            <PackageCheck
                              size={17}
                              strokeWidth={1.6}
                              className="shrink-0 text-ink-600 dark:text-zinc-400"
                            />
                          ) : (
                            <Truck
                              size={17}
                              strokeWidth={1.6}
                              className="shrink-0 text-ink-600 dark:text-zinc-400"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-ink-900 dark:text-zinc-100">
                              {order.logisticsTitle}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-ink-500 dark:text-zinc-400">
                              {claim?.sellerNote ? `Shop: ${claim.sellerNote}` : order.logisticsNote}
                            </p>
                          </div>
                          <ChevronRight
                            size={15}
                            className="shrink-0 text-ink-400 dark:text-zinc-400"
                          />
                        </Link>

                        {/* Sản phẩm */}
                        <Link href={`/don-hang/${order.id}`} className="mt-3 flex items-start gap-3.5">
                          <ProductThumb
                            category={order.category}
                            imageUrl={getOrderImageSrc(order)}
                            alt={order.product}
                            size={72}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 text-sm font-medium text-ink-900 dark:text-zinc-100">
                                {order.product}
                              </p>
                              <div className="shrink-0 text-right">
                                <p className="text-sm tabular-nums text-ink-900 dark:text-zinc-100">
                                  {formatVnd(order.price)}
                                </p>
                                <p className="mt-0.5 font-mono text-xs text-ink-400 dark:text-zinc-400">
                                  x{order.quantity}
                                </p>
                              </div>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-ink-500 dark:text-zinc-400">
                              {order.variant}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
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
                        </Link>
                      </div>

                      {/* Cuối thẻ: Mã đơn + Tổng tiền + Nút hành động */}
                      <div className="mt-3.5 border-t border-ink-900/6 pt-3 dark:border-white/10">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs text-ink-400 dark:text-zinc-400">
                            {order.id}
                          </span>
                          <p className="text-sm text-ink-600 dark:text-zinc-400">
                            Tổng{" "}
                            <span className="font-semibold tabular-nums text-ink-900 dark:text-zinc-50">
                              {formatVnd(order.totalPrice)}
                            </span>
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                          <LinkButton href={`/don-hang/${order.id}`} variant="secondary">
                            Chi tiết đơn
                          </LinkButton>
                          {renderOrderAction(order)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
