// Adapter thử thách và thẩm định ảnh theo v1.2:
// - POST /challenge trả HTTP 201 Challenge
// - POST /verify-claim gửi đúng 3 ảnh theo thứ tự: [0] cận chỗ hỏng, [1] cử chỉ, [2] mã + góc chụp, nén <= 600KB

import { compressImageForUpload } from "../image-utils";
import { apiFetch, apiFetchDetailed } from "./client";
import { isMockApi, VERIFY_TIMEOUT_MS } from "./config";
import {
  mapApiChallengeToChallenge,
  mapApiClaimToSubmittedClaim,
  mapVerifyResponse,
} from "./mappers";
import { mockCreateChallenge, mockVerifyClaim, type MockScenario } from "./mock";
import {
  ApiError,
  type Challenge,
  type Claim,
  type VerificationCompleted,
  type VerifyClaimInput,
  type VerifyClaimOutcome,
} from "./types";

export async function createChallenge(
  orderId: string,
  signal?: AbortSignal,
): Promise<Challenge> {
  if (isMockApi) {
    return mockCreateChallenge(orderId);
  }

  const raw = await apiFetch<unknown>("/challenge", {
    method: "POST",
    signal,
    body: JSON.stringify({ order_id: orderId }),
  });
  return mapApiChallengeToChallenge(raw);
}

export async function verifyClaim(
  input: VerifyClaimInput,
  options: { mockScenario?: MockScenario; signal?: AbortSignal } = {},
): Promise<VerifyClaimOutcome> {
  if (isMockApi) {
    const result = await mockVerifyClaim(input, options.mockScenario ?? "trusted");
    return {
      kind: "completed",
      result,
    };
  }

  if (input.photos.length !== 3) {
    throw new ApiError(
      "Cần chụp đủ đúng 3 ảnh theo thứ tự thử thách trước khi gửi thẩm định",
      "validation_error",
      422,
    );
  }

  const compressedBlobs = await Promise.all(
    input.photos.map((photo) =>
      compressImageForUpload(photo.blob, { maxDimension: 1600, maxBytes: 600 * 1024 }),
    ),
  );

  const form = new FormData();
  form.append("challenge_id", input.challengeId);
  form.append("order_id", input.orderId);
  form.append("description", input.description.slice(0, 1000));
  // Mô tả có dạng "Lỗi 1, Lỗi 2 — ghi chú": phần trước dấu gạch là lý do hoàn người mua chọn,
  // backend dùng để phân biệt khiếu nại hỏng và giao sai.
  form.append("issue", input.description.split(" — ")[0].slice(0, 200));

  compressedBlobs.forEach((blob, i) => {
    const ext = blob.type === "image/png" ? "png" : "jpg";
    form.append("images", blob, `anh-${i + 1}.${ext}`);
    form.append("captured_at", input.photos[i]!.capturedAt);
  });

  const { status, data } = await apiFetchDetailed<unknown>("/verify-claim", {
    method: "POST",
    body: form,
    timeoutMs: VERIFY_TIMEOUT_MS,
    signal: options.signal,
  });

  return mapVerifyResponse(data, status);
}

export async function getClaimStatus(
  claimId: string,
  signal?: AbortSignal,
): Promise<Claim> {
  const raw = await apiFetch<unknown>(`/claims/${encodeURIComponent(claimId)}`, {
    method: "GET",
    signal,
  });
  return mapApiClaimToSubmittedClaim(raw);
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError("Đã hủy chờ kết quả thẩm định", "request_aborted"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ApiError("Đã hủy chờ kết quả thẩm định", "request_aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function pollClaimVerification(
  claimId: string,
  options: {
    intervalMs?: number;
    maxAttempts?: number;
    signal?: AbortSignal;
    onPoll?: (attempt: number, maxAttempts: number) => void;
  } = {},
): Promise<VerificationCompleted> {
  const maxAttempts = options.maxAttempts ?? 20;
  const intervalMs = options.intervalMs ?? 2500;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    options.onPoll?.(attempt, maxAttempts);
    const claim = await getClaimStatus(claimId, options.signal);

    if (claim.status === "failed") {
      throw new ApiError(
        "Quá trình phân tích ảnh gặp lỗi trên máy chủ. Vui lòng thử lại",
        "verification_failed",
        500,
        claim.requestId,
      );
    }

    if (claim.status !== "processing" && claim.result) {
      return {
        kind: "completed",
        claimId: claim.claimId,
        result: claim.result,
        claim,
      };
    }

    if (attempt < maxAttempts) {
      await waitWithSignal(intervalMs, options.signal);
    }
  }

  throw new ApiError(
    "Hệ thống đang tiếp tục phân tích ảnh. Bạn có thể mở trang kết quả để kiểm tra lại sau giây lát",
    "verification_still_processing",
    202,
  );
}
