// Gọi API thật khi có NEXT_PUBLIC_API_BASE_URL, nếu không thì dùng API giả lập.

import { mockCreateChallenge, mockVerifyClaim, type MockScenario } from "./mock";
import { ApiError, type Challenge, type ClaimResult, type VerifyClaimInput } from "./types";

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");

export const isMockApi = BASE_URL === "";

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: string; message?: string };
    return new ApiError(body.error ?? `http_${res.status}`, body.message ?? "Máy chủ báo lỗi");
  } catch {
    return new ApiError(`http_${res.status}`, "Máy chủ báo lỗi");
  }
}

export async function createChallenge(orderId: string): Promise<Challenge> {
  if (isMockApi) return mockCreateChallenge(orderId);

  const res = await fetch(`${BASE_URL}/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order_id: orderId }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function verifyClaim(
  input: VerifyClaimInput,
  mockScenario: MockScenario,
): Promise<ClaimResult> {
  if (isMockApi) return mockVerifyClaim(input, mockScenario);

  const form = new FormData();
  form.append("challenge_id", input.challengeId);
  form.append("order_id", input.orderId);
  form.append("description", input.description);
  input.photos.forEach((photo, i) => {
    form.append("images", photo.blob, `anh-${i + 1}.jpg`);
    form.append("captured_at", photo.capturedAt);
  });

  const res = await fetch(`${BASE_URL}/verify-claim`, { method: "POST", body: form });
  if (!res.ok) throw await parseError(res);
  return res.json();
}
