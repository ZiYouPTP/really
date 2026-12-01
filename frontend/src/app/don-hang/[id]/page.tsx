import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderDetailScreen } from "@/components/orders/order-detail-screen";
import { DEMO_ORDERS } from "@/lib/orders";

export const metadata: Metadata = { title: "Chi tiết đơn hàng · REALLY!" };

export function generateStaticParams() {
  return DEMO_ORDERS.map((order) => ({ id: order.id }));
}

async function OrderDetailLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderDetailScreen orderId={id} />;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center p-8 text-sm text-ink-500">
          Đang tải chi tiết đơn hàng…
        </div>
      }
    >
      <OrderDetailLoader params={params} />
    </Suspense>
  );
}
