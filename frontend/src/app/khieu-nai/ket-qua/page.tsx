import { Suspense } from "react";
import type { Metadata } from "next";
import { ResultView } from "@/components/result/result-view";

export const metadata: Metadata = { title: "Kết quả thẩm định · REALLY!" };

async function ResultLoader({
  searchParams,
}: {
  searchParams: Promise<{ claim?: string }>;
}) {
  const { claim } = await searchParams;
  return <ResultView claimId={typeof claim === "string" && claim.trim() ? claim.trim() : undefined} />;
}

export default function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ claim?: string }>;
}) {
  return (
    <Suspense fallback={<ResultView />}>
      <ResultLoader searchParams={searchParams} />
    </Suspense>
  );
}
