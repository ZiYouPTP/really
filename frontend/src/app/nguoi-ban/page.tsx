import type { Metadata } from "next";
import { SellerWorkspace } from "@/components/merchant/seller-workspace";

export const metadata: Metadata = { title: "Workspace Người Bán · REALLY!" };

export default function SellerPage() {
  return <SellerWorkspace />;
}
