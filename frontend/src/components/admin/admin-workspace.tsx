"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ExternalLink,
  Layers,
  PlusCircle,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { IssueTagsEditor } from "@/components/merchant/issue-tags-editor";
import { OrderCreator } from "@/components/merchant/order-creator";
import { RefundInbox } from "@/components/merchant/refund-inbox";
import {
  ClaimVerdictPill,
  SellerDecisionPill,
  orderStatusTone,
} from "@/components/orders/order-badges";
import { ErrorStateCard, InlineErrorNotice, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { formatApiErrorDisplay, isMockApi } from "@/lib/api/client";
import { ROLE_LABEL } from "@/lib/auth";
import { getLatestClaimForOrder, useClaim } from "@/lib/claim-store";
import {
  ORDER_STATUS_LABEL,
  formatVnd,
  getOrderImageSrc,
  getOrderReturnIssues,
  type OrderStatus,
} from "@/lib/orders";

type AdminTab = "dispatch" | "create" | "refunds" | "accounts";

const ALL_STATUSES: OrderStatus[] = [
  "pending",
  "shipping",
  "delivered",
  "return_review",
  "refunded",
  "cancelled",
];

export function AdminWorkspace() {
  const router = useRouter();
  const {
    currentUser,
    authChecked,
    accounts,
    orders,
    ordersLoading,
    ordersError,
    claims,
    refreshOrders,
    updateOrderStatus,
    updateOrderReturnIssues,
    deleteOrder,
    resetDemoData,
  } = useClaim();

  const [tab, setTab] = useState<AdminTab>("dispatch");
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [editingIssuesOrderId, setEditingIssuesOrderId] = useState<string | null>(null);
  const [resetToast, setResetToast] = useState(false);
  const [actionError, setActionError] = useState<{ message: string; requestId?: string } | null>(
    null,
  );

  useEffect(() => {
    if (!authChecked) return;
    if (!currentUser) {
      router.replace("/");
    } else if (currentUser.role !== "admin") {
      router.replace(currentUser.role === "seller" ? "/nguoi-ban" : "/don-hang");
    }
  }, [authChecked, currentUser, router]);

  const filteredOrders = useMemo(
    () =>
      statusFilter === "all"
        ? orders
        : orders.filter((order) => order.status === statusFilter),
    [orders, statusFilter],
  );

  const pendingClaimsCount = claims.filter((c) => c.sellerDecision === "pending").length;

  function handleReset() {
    resetDemoData();
    setResetToast(true);
    setTimeout(() => setResetToast(false), 2200);
  }

  async function handleStatusUpdate(orderId: string, nextStatus: OrderStatus) {
    setActionError(null);
    try {
      await updateOrderStatus(orderId, nextStatus);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể đổi trạng thái đơn hàng");
      setActionError({ message: info.message, requestId: info.requestId });
    }
  }

  async function handleIssuesUpdate(orderId: string, next: string[]) {
    setActionError(null);
    try {
      await updateOrderReturnIssues(orderId, next);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể cập nhật lý do hoàn hàng");
      setActionError({ message: info.message, requestId: info.requestId });
    }
  }

  async function handleDeleteOrder(orderId: string) {
    setActionError(null);
    try {
      await deleteOrder(orderId);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể xóa đơn hàng");
      setActionError({ message: info.message, requestId: info.requestId });
    }
  }

  if (!authChecked || !currentUser || currentUser.role !== "admin") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink-50 p-6 text-sm text-ink-500 dark:bg-zinc-950 dark:text-zinc-400">
        {authChecked ? "Đang kiểm tra quyền Admin Demo…" : "Đang kiểm tra phiên đăng nhập…"}
      </div>
    );
  }

  return (
    <div className="bg-editorial-grid flex min-h-dvh flex-col overflow-x-hidden">
      <WorkspaceHeader />

      <main className="flex w-full min-w-0 flex-1 flex-col gap-6 px-4 pb-14 pt-6 sm:px-6 lg:px-10 xl:px-14">
        {/* Dải điều khiển nhanh cho buổi Demo Ban Tổ Chức */}
        <section className="bg-editorial-grid flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink-900/10 p-5 shadow-xs sm:p-6 dark:border-white/10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500 dark:text-zinc-400">
              Bảng điều phối trình diễn (Demo Controller)
            </p>
            <h1 className="mt-1 text-lg font-semibold text-ink-950 sm:text-xl dark:text-zinc-50">
              Quản trị dữ liệu giả lập REALLY!
            </h1>
            <p className="mt-0.5 text-xs text-ink-600 dark:text-zinc-300">
              Mọi đơn hàng tạo mới hoặc đổi trạng thái tại đây đều ánh xạ trực tiếp sang Trang Người
              mua và Trang Người bán
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/don-hang"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-900/12 bg-white px-3 text-xs font-medium text-ink-800 hover:bg-ink-50 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Mở trang Người mua
              <ExternalLink size={13} />
            </Link>
            <Link
              href="/nguoi-ban"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-900/12 bg-white px-3 text-xs font-medium text-ink-800 hover:bg-ink-50 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Mở trang Người bán
              <ExternalLink size={13} />
            </Link>
            {isMockApi ? (
              <Button variant="secondary" onClick={handleReset}>
                <RotateCcw size={14} />
                {resetToast ? "Đã khôi phục mẫu" : "Khôi phục dữ liệu mẫu"}
              </Button>
            ) : null}
          </div>
        </section>

        {actionError ? (
          <InlineErrorNotice message={actionError.message} requestId={actionError.requestId} />
        ) : null}

        {/* Thanh tab điều hướng Admin */}
        <nav
          aria-label="Chức năng Admin Demo"
          className="flex gap-2 overflow-x-auto rounded-xl border border-ink-900/8 bg-white p-2 dark:border-white/10 dark:bg-zinc-900"
        >
          <button
            type="button"
            onClick={() => setTab("dispatch")}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ${
              tab === "dispatch"
                ? "bg-ink-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "text-ink-700 hover:bg-ink-50 dark:text-zinc-300 dark:hover:bg-white/10"
            }`}
          >
            <Layers size={15} />
            Điều phối trạng thái đơn ({orders.length})
          </button>

          {isMockApi ? (
          <button
            type="button"
            onClick={() => setTab("create")}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ${
              tab === "create"
                ? "bg-ink-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "text-ink-700 hover:bg-ink-50 dark:text-zinc-300 dark:hover:bg-white/10"
            }`}
          >
            <PlusCircle size={15} />
            Tạo đơn giả lập
          </button>
          ) : null}

          <button
            type="button"
            onClick={() => setTab("refunds")}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ${
              tab === "refunds"
                ? "bg-ink-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "text-ink-700 hover:bg-ink-50 dark:text-zinc-300 dark:hover:bg-white/10"
            }`}
          >
            <ShieldAlert size={15} />
            Quản lý hoàn tiền toàn sàn
            {pendingClaimsCount > 0 ? (
              <span className="rounded-full bg-bad px-1.5 py-0.2 font-mono text-[10px] text-white">
                {pendingClaimsCount}
              </span>
            ) : null}
          </button>

          {isMockApi ? (
          <button
            type="button"
            onClick={() => setTab("accounts")}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ${
              tab === "accounts"
                ? "bg-ink-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "text-ink-700 hover:bg-ink-50 dark:text-zinc-300 dark:hover:bg-white/10"
            }`}
          >
            <Users size={15} />
            Tài khoản ({accounts.length})
          </button>
          ) : null}
        </nav>

        {/* Nội dung từng tab */}
        {tab === "dispatch" ? (
          <section className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-900/6 pb-3.5 dark:border-white/10">
              <h2 className="text-sm font-semibold text-ink-950 dark:text-zinc-50">
                Bảng ánh xạ trạng thái đơn hàng sang Người mua & Người bán
              </h2>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    statusFilter === "all"
                      ? "bg-ink-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-ink-100 text-ink-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }`}
                >
                  Tất cả ({orders.length})
                </button>
                {ALL_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full px-2.5 py-1 text-xs ${
                      statusFilter === st
                        ? "bg-ink-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-ink-100 text-ink-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {ORDER_STATUS_LABEL[st]}
                  </button>
                ))}
              </div>
            </div>

            {ordersLoading && orders.length === 0 ? (
              <div className="py-6">
                <LoadingStateCard label="Đang tải danh sách đơn hàng toàn sàn…" />
              </div>
            ) : ordersError && orders.length === 0 ? (
              <div className="py-6">
                <ErrorStateCard
                  error={ordersError}
                  fallback="Không tải được đơn hàng toàn sàn"
                  onRetry={() => void refreshOrders()}
                />
              </div>
            ) : (
              <ul className="divide-y divide-ink-900/6 dark:divide-white/10">
                {filteredOrders.map((order) => {
                  const claim = getLatestClaimForOrder(claims, order.id);
                  const issues = getOrderReturnIssues(order);
                  const editingIssues = editingIssuesOrderId === order.id;
                  return (
                    <li key={order.id} className="flex flex-col gap-3 py-3.5">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <ProductThumb
                            category={order.category}
                            imageUrl={getOrderImageSrc(order)}
                            alt={order.product}
                            size={54}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-ink-900 dark:text-zinc-100">
                                {order.id}
                              </span>
                              <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[11px] text-ink-700 dark:bg-zinc-800 dark:text-zinc-200">
                                {order.shop}
                              </span>
                              <span className={`text-xs font-medium ${orderStatusTone(order.status)}`}>
                                {ORDER_STATUS_LABEL[order.status]}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-sm font-medium text-ink-900 dark:text-zinc-100">
                              {order.product}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">
                              Người mua: {order.buyerName} · {formatVnd(order.totalPrice)} ·{" "}
                              {order.logisticsNote}
                            </p>
                            <p className="mt-1 truncate text-[11px] text-ink-500 dark:text-zinc-400">
                              Lý do hoàn ({issues.length}): {issues.join(" · ")}
                            </p>
                            {claim ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {claim.result ? (
                                  <ClaimVerdictPill verdict={claim.result.verdict} />
                                ) : null}
                                <SellerDecisionPill decision={claim.sellerDecision} />
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isMockApi ? (
                            <>
                              <select
                                aria-label={`Chọn trạng thái cho ${order.id}`}
                                value={order.status}
                                onChange={(e) =>
                                  void handleStatusUpdate(order.id, e.target.value as OrderStatus)
                                }
                                className="h-9 rounded-lg border border-ink-900/15 bg-ink-50 px-3 text-xs font-medium text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
                              >
                                {ALL_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {ORDER_STATUS_LABEL[st]}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => setEditingIssuesOrderId(editingIssues ? null : order.id)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-900/12 bg-white px-3 text-xs font-medium text-ink-800 hover:bg-ink-50 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                              >
                                <Settings2 size={13} />
                                {editingIssues ? "Đóng lý do" : `Lý do hoàn (${issues.length})`}
                              </button>
                            </>
                          ) : null}

                          <Link
                            href={`/don-hang/${order.id}`}
                            className="inline-flex h-9 items-center rounded-lg border border-ink-900/10 px-3 text-xs font-medium text-ink-700 hover:bg-ink-50 dark:border-white/15 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            Xem góc nhìn Mua
                          </Link>

                          {isMockApi ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteOrder(order.id)}
                              aria-label={`Xóa đơn ${order.id}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-ink-900/10 text-ink-500 hover:bg-bad-soft hover:text-bad dark:border-white/15 dark:text-zinc-400 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                            >
                              <Trash2 size={14} />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {editingIssues ? (
                        <div className="rounded-xl border border-ink-900/8 bg-ink-50/70 p-3.5 dark:border-white/10 dark:bg-zinc-800/70">
                          <IssueTagsEditor
                            value={issues}
                            category={order.category}
                            onChange={(next) => void handleIssuesUpdate(order.id, next)}
                            compact
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {tab === "create" ? (
          <OrderCreator mode="admin" onCreated={() => setTab("dispatch")} />
        ) : null}

        {tab === "refunds" ? <RefundInbox scope="all" /> : null}

        {tab === "accounts" ? (
          <section className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900">
            <h2 className="text-sm font-semibold text-ink-950 dark:text-zinc-50">
              Danh sách tài khoản đã đăng ký trong hệ thống
            </h2>
            <ul className="mt-3 divide-y divide-ink-900/6 dark:divide-white/10">
              {accounts.map((acc) => (
                <li
                  key={acc.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-ink-900 dark:text-zinc-100">
                      {acc.name}{" "}
                      {acc.shopName ? (
                        <span className="text-xs font-normal text-ink-500 dark:text-zinc-400">
                          · {acc.shopName}
                        </span>
                      ) : null}
                    </p>
                    <p className="font-mono text-xs text-ink-500 dark:text-zinc-400">{acc.email}</p>
                  </div>
                  <span className="rounded-full border border-ink-900/10 bg-ink-50 px-2.5 py-0.5 text-xs font-medium text-ink-800 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200">
                    {ROLE_LABEL[acc.role]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
