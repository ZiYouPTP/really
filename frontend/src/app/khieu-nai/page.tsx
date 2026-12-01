import { Suspense } from "react";
import type { Metadata } from "next";
import { NewClaimScreen } from "@/components/claim/new-claim-screen";

export const metadata: Metadata = { title: "Yêu cầu hoàn tiền · REALLY!" };

async function ClaimLoader({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  return <NewClaimScreen initialOrderId={typeof order === "string" ? order : undefined} />;
}

export default function NewClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  return (
    <Suspense fallback={<NewClaimScreen />}>
      <ClaimLoader searchParams={searchParams} />
    </Suspense>
  );
}
