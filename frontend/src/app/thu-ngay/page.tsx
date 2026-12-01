import type { Metadata } from "next";
import { TryNowScreen } from "@/components/demo/try-now-screen";

export const metadata: Metadata = {
  title: "Thử ngay · REALLY!",
  description: "Trải nghiệm công khai các ca thẩm định ảnh khiếu nại hoàn tiền bằng AI.",
};

export default function TryNowPage() {
  return <TryNowScreen />;
}
