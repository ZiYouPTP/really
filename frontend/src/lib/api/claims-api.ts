// Adapter khiếu nại và quyết định hoàn tiền theo Thỏa thuận API v1.2.

import { apiFetch } from "./client";
import { isMockApi } from "./config";
import { mapApiClaimToSubmittedClaim, mapClaimListToPaginated, mapDecisionResponse } from "./mappers";
import { mockDecideClaim, mockGetClaim, mockListClaims } from "./mock-store";
import type {
  Claim,
  ClaimListParams,
  DecisionInput,
  DecisionResponse,
  Paginated,
} from "./types";

function buildClaimQuery(params?: ClaimListParams): string {
  if (!params) return "";
  const search = new URLSearchParams();
  if (params.status && params.status !== "all") search.set("status", params.status);
  if (params.sellerDecision && params.sellerDecision !== "all") {
    search.set("seller_decision", params.sellerDecision);
  }
  if (params.orderId) search.set("order_id", params.orderId);
  if (params.source && params.source !== "all") search.set("source", params.source);
  if (params.page) search.set("page", String(params.page));
  if (params.pageSize) search.set("page_size", String(params.pageSize));
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export async function listClaims(
  params?: ClaimListParams,
  signal?: AbortSignal,
): Promise<Paginated<Claim>> {
  if (isMockApi) {
    return mockListClaims(params);
  }
  const raw = await apiFetch<unknown>(`/claims${buildClaimQuery(params)}`, {
    method: "GET",
    signal,
  });
  return mapClaimListToPaginated(raw);
}

export async function getClaim(claimId: string, signal?: AbortSignal): Promise<Claim> {
  if (isMockApi) {
    return mockGetClaim(claimId);
  }
  const raw = await apiFetch<unknown>(`/claims/${encodeURIComponent(claimId)}`, {
    method: "GET",
    signal,
  });
  return mapApiClaimToSubmittedClaim(raw);
}

export async function submitDecision(
  claimId: string,
  input: DecisionInput,
): Promise<DecisionResponse> {
  if (isMockApi) {
    return mockDecideClaim(claimId, input);
  }
  const trimmedNote = input.note?.trim().slice(0, 300);
  const raw = await apiFetch<unknown>(`/claims/${encodeURIComponent(claimId)}/decision`, {
    method: "POST",
    body: JSON.stringify({
      decision: input.decision,
      note: trimmedNote || undefined,
    }),
  });
  return mapDecisionResponse(raw);
}
