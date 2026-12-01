import { Suspense } from "react";
import type { Metadata } from "next";
import { OrdersScreen } from "@/components/orders/orders-screen";

export const metadata: Metadata = { title: "Quản lý đơn hàng · REALLY!" };

async function OrdersWithSearch({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  return <OrdersScreen initialQuery={typeof q === "string" ? q : ""} />;
}

export default function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  return (
    <Suspense fallback={<OrdersScreen />}>
      <OrdersWithSearch searchParams={searchParams} />
    </Suspense>
  );
}
