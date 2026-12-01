"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Package,
  PlusCircle,
  Settings2,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import {
  ClaimVerdictPill,
  ClaimStatusPill,
  orderStatusTone,
} from "@/components/orders/order-badges";
import { ErrorStateCard, InlineErrorNotice, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { formatApiErrorDisplay, isMockApi } from "@/lib/api/client";
import { getLatestClaimForOrder, useClaim } from "@/lib/claim-store";
import {
  ORDER_STATUS_LABEL,
  formatVnd,
  getOrderImageSrc,
  getOrderReturnIssues,
  type OrderStatus,
} from "@/lib/orders";
import { IssueTagsEditor } from "./issue-tags-editor";
import { OrderCreator } from "./order-creator";
import { RefundInbox } from "./refund-inbox";

type SellerTab = "overview" | "orders" | "refunds";

const REVENUE_SERIES = [
  { day: "T2", value: 420_000 },
  { day: "T3", value: 680_000 },
  { day: "T4", value: 510_000 },
  { day: "T5", value: 890_000 },
  { day: "T6", value: 760_000 },
  { day: "T7", value: 1_120_000 },
  { day: "CN", value: 940_000 },
];

export function SellerWorkspace() {
  const router = useRouter();
  const {
    currentUser,
    authChecked,
    orders,
    ordersLoading,
    ordersError,
    claims,
    claimsError,
    refreshOrders,
    refreshClaims,
    updateOrderStatus,
    updateOrderReturnIssues,
  } = useClaim();
  const [tab, setTab] = useState<SellerTab>("overview");
  const [showCreate, setShowCreate] = useState(false);
  const [editingIssuesOrderId, setEditingIssuesOrderId] = useState<string | null>(null);
  const [preferredClaimOrderId, setPreferredClaimOrderId] = useState<string | undefined>(undefined);
  const [actionError, setActionError] = useState<{ message: string; requestId?: string } | null>(
    null,
  );

  useEffect(() => {
    if (!authChecked) return;
    if (!currentUser) {
      router.replace("/");
    } else if (currentUser.role === "buyer") {
      router.replace("/don-hang");
    }
  }, [authChecked, currentUser, router]);

  const sellerOrders = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === "admin") return orders;
    return orders.filter(
      (order) =>
        order.sellerId === currentUser.id ||
        (currentUser.shopName && order.shop === currentUser.shopName),
    );
  }, [orders, currentUser]);

  const sellerClaims = useMemo(() => {
    const ids = new Set(sellerOrders.map((o) => o.id));
    return claims.filter((c) => ids.has(c.orderId));
  }, [sellerOrders, claims]);

  const metrics = useMemo(() => {
    const grossRevenue = sellerOrders
      .filter((o) => o.status !== "cancelled" && o.status !== "refunded")
      .reduce((sum, o) => sum + o.totalPrice, 0);
    const deliveredCount = sellerOrders.filter((o) => o.status === "delivered").length;
    const pendingRefunds = sellerClaims.filter((c) => c.status === "pending_review").length;
    const suspectedCount = sellerClaims.filter(
      (c) => c.result && c.result.verdict !== "TRUSTED",
    ).length;
    return { grossRevenue, deliveredCount, pendingRefunds, suspectedCount };
  }, [sellerOrders, sellerClaims]);

  async function handleStatusChange(orderId: string, nextStatus: OrderStatus) {
    setActionError(null);
    try {
      await updateOrderStatus(orderId, nextStatus);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể cập nhật trạng thái đơn hàng");
      setActionError({ message: info.message, requestId: info.requestId });
    }
  }

  async function handleIssuesChange(orderId: string, issues: string[]) {
    setActionError(null);
    try {
      await updateOrderReturnIssues(orderId, issues);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể cập nhật lý do hoàn hàng");
      setActionError({ message: info.message, requestId: info.requestId });
    }
  }

  const maxChartValue = Math.max(...REVENUE_SERIES.map((d) => d.value), 1);

  if (!authChecked || !currentUser || currentUser.role === "buyer") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink-50 p-6 text-sm text-ink-500 dark:bg-zinc-950 dark:text-zinc-400">
        {authChecked ? "Đang tải không gian Người bán…" : "Đang kiểm tra phiên đăng nhập…"}
      </div>
    );
  }

  const navItems: { id: SellerTab; label: string; icon: typeof BarChart3; badge?: number }[] = [
    { id: "overview", label: "Tổng quan & Doanh thu", icon: BarChart3 },
    { id: "orders", label: "Đơn hàng & Tạo đơn", icon: Package, badge: sellerOrders.length },
    {
      id: "refunds",
      label: "Yêu cầu hoàn tiền",
      icon: ShieldAlert,
      badge: metrics.pendingRefunds,
    },
  ];

  return (
    <div className="bg-editorial-grid flex min-h-dvh flex-col overflow-x-hidden">
      <WorkspaceHeader />

      <div className="grid w-full flex-1 gap-6 px-4 pb-14 pt-6 sm:px-6 lg:grid-cols-12 lg:px-10 xl:px-14">
        {/* Sidebar điều hướng Người bán (Máy tính) + Tab ngang (Điện thoại) */}
        <aside className="min-w-0 lg:col-span-3">
          <div className="rounded-xl border border-ink-900/8 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-500 dark:text-zinc-400">
              Cửa hàng quản lý
            </p>
            <h1 className="mt-1 text-base font-semibold text-ink-950 dark:text-zinc-50">
              {currentUser.shopName || currentUser.name}
            </h1>
            <p className="text-xs text-ink-500 dark:text-zinc-400">{currentUser.email}</p>

            {isMockApi ? (
            <Button
              size="md"
              className="mt-4 w-full"
              onClick={() => {
                setTab("orders");
                setShowCreate(true);
              }}
            >
              <PlusCircle size={15} />
              Tạo đơn hàng mới
            </Button>
            ) : null}
          </div>

          <nav
            aria-label="Menu Người bán"
            className="mt-3 flex gap-1.5 overflow-x-auto rounded-xl border border-ink-900/8 bg-white p-2 lg:flex-col dark:border-white/10 dark:bg-zinc-900"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? "bg-ink-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-ink-700 hover:bg-ink-50 dark:text-zinc-300 dark:hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon size={16} strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] ${
                        active
                          ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-950"
                          : "bg-ink-100 text-ink-700 dark:bg-zinc-800 dark:text-zinc-200"
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Nội dung chính */}
        <main className="flex min-w-0 flex-col gap-5 lg:col-span-9">
          {actionError ? (
            <InlineErrorNotice message={actionError.message} requestId={actionError.requestId} />
          ) : null}

          {tab === "overview" ? (
            <>
              {ordersError ? (
                <InlineErrorNotice
                  {...formatApiErrorDisplay(ordersError)}
                  onRetry={() => {
                    void refreshOrders();
                    void refreshClaims();
                  }}
                />
              ) : claimsError ? (
                <InlineErrorNotice
                  {...formatApiErrorDisplay(claimsError)}
                  onRetry={() => void refreshClaims()}
                />
              ) : null}

              {/* KPI cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-ink-900/8 border-t-2 border-t-accent bg-white p-4 shadow-2xs dark:border-white/10 dark:border-t-accent dark:bg-zinc-900">
                  <p className="text-xs text-ink-500 dark:text-zinc-400">Doanh thu ghi nhận</p>
                  <p className="mt-2 font-mono text-xl font-bold text-ink-950 sm:text-2xl dark:text-zinc-50">
                    {formatVnd(metrics.grossRevenue)}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-good dark:text-emerald-400">
                    <TrendingUp size={12} />
                    Tính trên đơn đã giao
                  </p>
                </div>

                <div className="rounded-2xl border border-ink-900/8 border-t-2 border-t-captcha bg-white p-4 shadow-2xs dark:border-white/10 dark:border-t-captcha dark:bg-zinc-900">
                  <p className="text-xs text-ink-500 dark:text-zinc-400">Tổng đơn hàng</p>
                  <p className="mt-2 font-mono text-xl font-bold text-ink-950 sm:text-2xl dark:text-zinc-50">
                    {sellerOrders.length}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-500 dark:text-zinc-400">
                    {metrics.deliveredCount} đơn đã giao
                  </p>
                </div>

                <div className="rounded-2xl border border-ink-900/8 border-t-2 border-t-warn bg-white p-4 shadow-2xs dark:border-white/10 dark:border-t-warn dark:bg-zinc-900">
                  <p className="text-xs text-ink-500 dark:text-zinc-400">Hoàn tiền chờ duyệt</p>
                  <p className="mt-2 font-mono text-xl font-bold text-warn sm:text-2xl dark:text-amber-400">
                    {metrics.pendingRefunds}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-500 dark:text-zinc-400">
                    Đã có báo cáo CAPTCHA
                  </p>
                </div>

                <div className="rounded-2xl border border-ink-900/8 border-t-2 border-t-bad bg-white p-4 shadow-2xs dark:border-white/10 dark:border-t-bad dark:bg-zinc-900">
                  <p className="text-xs text-ink-500 dark:text-zinc-400">Cảnh báo AI lọc ra</p>
                  <p className="mt-2 font-mono text-xl font-bold text-bad sm:text-2xl dark:text-red-400">
                    {metrics.suspectedCount}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-500 dark:text-zinc-400">
                    Thiếu căn cứ / nghi giả
                  </p>
                </div>
              </div>

              {/* Biểu đồ doanh thu 7 ngày gọn sạch */}
              <section className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-ink-950 dark:text-zinc-50">
                      Biểu đồ doanh thu 7 ngày gần nhất
                    </h2>
                    <p className="text-xs text-ink-500 dark:text-zinc-400">
                      Số liệu minh họa của shop demo
                    </p>
                  </div>
                  <Button variant="secondary" onClick={() => setTab("refunds")}>
                    Xem hộp thư hoàn tiền ({metrics.pendingRefunds})
                  </Button>
                </div>

                <div className="mt-5 grid h-44 grid-cols-7 items-end gap-2 sm:gap-4">
                  {REVENUE_SERIES.map((bar, idx) => {
                    const heightPct = Math.round((bar.value / maxChartValue) * 100);
                    return (
                      <div key={bar.day} className="flex h-full flex-col items-center justify-end gap-1.5">
                        <span className="hidden font-mono text-[10px] text-ink-500 sm:inline dark:text-zinc-400">
                          {Math.round(bar.value / 1000)}k
                        </span>
                        <div className="flex w-full flex-1 items-end justify-center">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[42px] rounded-t-md transition-all ${
                              idx === REVENUE_SERIES.length - 2
                                ? "bg-accent"
                                : "bg-ink-200 hover:bg-captcha dark:bg-zinc-700 dark:hover:bg-blue-500"
                            }`}
                          />
                        </div>
                        <span className="font-mono text-xs text-ink-600 dark:text-zinc-400">
                          {bar.day}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Danh sách yêu cầu hoàn tiền mới nhất */}
              <section className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink-950 dark:text-zinc-50">
                    Yêu cầu hoàn tiền gần đây từ Người mua
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("refunds")}
                    className="text-xs font-medium text-captcha hover:underline dark:text-blue-400"
                  >
                    Mở tất cả
                  </button>
                </div>

                {sellerClaims.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-500 dark:text-zinc-400">
                    Chưa có yêu cầu hoàn tiền nào.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-ink-900/6 dark:divide-white/10">
                    {sellerClaims.slice(0, 4).map((claim) => (
                      <li
                        key={claim.claimId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                            <span className="font-mono">{claim.orderId}</span> · {claim.buyerName}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-ink-500 dark:text-zinc-400">
                            {claim.result?.summary ?? "Đang phân tích bộ ảnh xác thực…"}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {claim.result ? <ClaimVerdictPill verdict={claim.result.verdict} /> : null}
                          <ClaimStatusPill status={claim.status} decision={claim.sellerDecision} />
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setPreferredClaimOrderId(claim.orderId);
                              setTab("refunds");
                            }}
                          >
                            Xử lý
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : null}

          {tab === "orders" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink-950 dark:text-zinc-50">
                    Quản lý đơn hàng bán
                  </h2>
                  <p className="text-xs text-ink-500 dark:text-zinc-400">
                    Tạo đơn hàng kèm ảnh và cập nhật trạng thái giao hàng đồng bộ sang Người mua
                  </p>
                </div>
                {isMockApi ? (
                <Button onClick={() => setShowCreate((prev) => !prev)}>
                  <PlusCircle size={15} />
                  {showCreate ? "Ẩn biểu mẫu tạo đơn" : "Tạo đơn mới"}
                </Button>
                ) : null}
              </div>

              {showCreate ? (
                <OrderCreator mode="seller" onCreated={() => setShowCreate(false)} />
              ) : null}

              {ordersLoading && sellerOrders.length === 0 ? (
                <LoadingStateCard label="Đang tải danh sách đơn hàng bán…" />
              ) : ordersError && sellerOrders.length === 0 ? (
                <ErrorStateCard
                  error={ordersError}
                  fallback="Không tải được đơn hàng bán"
                  onRetry={() => void refreshOrders()}
                />
              ) : sellerOrders.length === 0 ? (
                <div className="rounded-xl border border-ink-900/8 bg-white px-6 py-12 text-center dark:border-white/10 dark:bg-zinc-900">
                  <p className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                    Chưa có đơn hàng nào
                  </p>
                  <p className="mt-1 text-xs text-ink-500 dark:text-zinc-400">
                    Bấm &ldquo;Tạo đơn mới&rdquo; ở trên để phát hành đơn hàng đầu tiên.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-ink-900/8 bg-white dark:border-white/10 dark:bg-zinc-900">
                  <ul className="divide-y divide-ink-900/6 dark:divide-white/10">
                    {sellerOrders.map((order) => {
                      const claim = getLatestClaimForOrder(claims, order.id);
                      const issues = getOrderReturnIssues(order);
                      const editingIssues = editingIssuesOrderId === order.id;
                      return (
                        <li key={order.id} className="flex flex-col gap-3 p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-start gap-3">
                              <ProductThumb
                                category={order.category}
                                imageUrl={getOrderImageSrc(order)}
                                alt={order.product}
                                size={56}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-ink-900 dark:text-zinc-100">
                                    {order.id}
                                  </span>
                                  <span
                                    className={`text-xs font-medium ${orderStatusTone(order.status)}`}
                                  >
                                    {ORDER_STATUS_LABEL[order.status]}
                                  </span>
                                  {claim ? (
                                    <ClaimStatusPill status={claim.status} decision={claim.sellerDecision} />
                                  ) : null}
                                </div>
                                <p className="mt-1 truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                                  {order.product}
                                </p>
                                <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">
                                  Khách: {order.buyerName} · {order.variant} ·{" "}
                                  <span className="font-mono text-ink-800 dark:text-zinc-200">
                                    {formatVnd(order.totalPrice)}
                                  </span>
                                </p>
                                <p className="mt-1 truncate text-[11px] text-ink-500 dark:text-zinc-400">
                                  Lý do hoàn ({issues.length}): {issues.join(" · ")}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {isMockApi ? (
                                <>
                                  <select
                                    aria-label={`Đổi trạng thái đơn ${order.id}`}
                                    value={order.status}
                                    onChange={(e) =>
                                      void handleStatusChange(order.id, e.target.value as OrderStatus)
                                    }
                                    className="h-9 rounded-lg border border-ink-900/12 bg-ink-50 px-2.5 text-xs font-medium text-ink-800 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
                                  >
                                    <option value="pending">Chờ xác nhận</option>
                                    <option value="shipping">Đang vận chuyển</option>
                                    <option value="delivered">Đã hoàn tất đơn hàng</option>
                                    <option value="return_review">Đang xử lý hoàn tiền</option>
                                    <option value="refunded">Đã hoàn tiền</option>
                                    <option value="cancelled">Đã hủy</option>
                                  </select>

                                  <Button
                                    variant="secondary"
                                    onClick={() =>
                                      setEditingIssuesOrderId(editingIssues ? null : order.id)
                                    }
                                  >
                                    <Settings2 size={14} />
                                    {editingIssues ? "Đóng cài đặt lỗi" : "Cài đặt lỗi hoàn"}
                                  </Button>
                                </>
                              ) : null}

                              {claim ? (
                                <Button
                                  variant="secondary"
                                  onClick={() => {
                                    setPreferredClaimOrderId(order.id);
                                    setTab("refunds");
                                  }}
                                >
                                  Duyệt hoàn tiền
                                </Button>
                              ) : null}
                            </div>
                          </div>

                          {editingIssues ? (
                            <div className="rounded-xl border border-ink-900/8 bg-ink-50/70 p-3.5 dark:border-white/10 dark:bg-zinc-800/70">
                              <IssueTagsEditor
                                value={issues}
                                category={order.category}
                                onChange={(next) => void handleIssuesChange(order.id, next)}
                                compact
                              />
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          ) : null}

          {tab === "refunds" ? (
            <RefundInbox
              scope={currentUser.role === "admin" ? "all" : "seller"}
              preferredOrderId={preferredClaimOrderId}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}
