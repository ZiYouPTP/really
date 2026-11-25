"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ProductThumb } from "@/components/ui/product-thumb";
import { MockBadge } from "@/components/ui/mock-badge";
import { createChallenge } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { useClaim } from "@/lib/claim-store";
import { DEMO_ORDERS, formatVnd } from "@/lib/orders";

const QUICK_ISSUES = ["Vỡ, mẻ", "Sai màu", "Rách, lỗi may", "Héo, hỏng"];

export default function NewClaimPage() {
  const router = useRouter();
  const { startClaim } = useClaim();
  const [orderId, setOrderId] = useState(DEMO_ORDERS[0].id);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canStart = description.trim().length >= 3 && !loading;

  async function handleStart() {
    setLoading(true);
    setError(null);
    try {
      const challenge = await createChallenge(orderId);
      startClaim(orderId, description.trim(), challenge);
      router.push("/khieu-nai/chup");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không tạo được thử thách. Thử lại sau.");
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeader title="Khiếu nại hàng lỗi" backHref="/" right={<MockBadge />} />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-8 pt-5">
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium text-ink-900">Đơn hàng bị lỗi</legend>
          <div className="mt-3 flex flex-col gap-2">
            {DEMO_ORDERS.map((order) => {
              const selected = order.id === orderId;
              return (
                <label
                  key={order.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-white p-3 transition-colors ${
                    selected ? "border-accent ring-1 ring-accent" : "border-ink-900/8 hover:border-ink-900/20"
                  }`}
                >
                  <input
                    type="radio"
                    name="order"
                    value={order.id}
                    checked={selected}
                    onChange={() => setOrderId(order.id)}
                    className="sr-only"
                  />
                  <ProductThumb category={order.category} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-900">{order.product}</span>
                    <span className="mt-0.5 block truncate text-xs text-ink-500">
                      {order.shop} · {order.variant}
                    </span>
                    <span className="mt-1 block text-xs text-ink-500">
                      <span className="font-mono">{order.id}</span> · giao {order.deliveredOn}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-2">
                    <span className="text-sm tabular-nums text-ink-900">{formatVnd(order.price)}</span>
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                        selected ? "border-accent bg-accent text-white" : "border-ink-300"
                      }`}
                    >
                      {selected ? <Check size={12} strokeWidth={2.5} /> : null}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-6">
          <label htmlFor="description" className="text-sm font-medium text-ink-900">
            Sản phẩm bị lỗi thế nào
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_ISSUES.map((issue) => (
              <button
                key={issue}
                type="button"
                onClick={() => setDescription((prev) => (prev.trim() ? `${prev.trim()}, ${issue.toLowerCase()}` : issue))}
                className="rounded-full border border-ink-900/10 bg-white px-3 py-1.5 text-sm text-ink-700 hover:border-ink-900/25"
              >
                {issue}
              </button>
            ))}
          </div>
          <textarea
            id="description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ví dụ: Miệng cốc bị mẻ một góc khi mở hộp"
            className="mt-3 w-full resize-none rounded-xl border border-ink-900/10 bg-white p-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div className="mt-6 flex gap-3 rounded-xl bg-accent-soft p-4 text-sm leading-relaxed text-ink-800">
          <Clock size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-accent" />
          <p>
            Bước tiếp theo, bạn nhận một thử thách gồm mã số, cử chỉ và góc chụp. Bạn có{" "}
            <span className="font-medium">2 phút</span> để chụp 2 ảnh theo thử thách. Chuẩn bị sẵn giấy và bút
          </p>
        </div>

        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-bad-soft p-3 text-sm text-bad">
            {error}
          </p>
        ) : null}

        <div className="mt-auto pt-8">
          <Button size="lg" className="w-full" disabled={!canStart} onClick={handleStart}>
            {loading ? "Đang tạo thử thách…" : "Nhận thử thách và chụp"}
          </Button>
          {description.trim().length < 3 ? (
            <p className="mt-2 text-center text-xs text-ink-500">Mô tả ngắn chỗ lỗi để tiếp tục</p>
          ) : null}
        </div>
      </main>
    </>
  );
}
