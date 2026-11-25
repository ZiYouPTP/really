import type { Metadata } from "next";
import { ResultView } from "@/components/result/result-view";

export const metadata: Metadata = { title: "Kết quả thẩm định · Thật Không?" };

export default function ResultPage() {
  return <ResultView />;
}
