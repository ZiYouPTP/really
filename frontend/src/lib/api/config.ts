// Cấu hình endpoint và timeout theo thỏa thuận API v1.2.
// NEXT_PUBLIC_API_BASE_URL đã bao gồm tiền tố /api/v1 (vd: http://localhost:8000/api/v1). Để trống = API giả lập.

const RAW_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export const isMockApi = API_BASE_URL === "";

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback;
}

export const DEFAULT_API_TIMEOUT_MS = parsePositiveInt(
  process.env.NEXT_PUBLIC_API_TIMEOUT_MS,
  30_000,
);

// Thỏa thuận v1.2: frontend chờ tối đa 60 giây cho POST /verify-claim.
export const VERIFY_TIMEOUT_MS = parsePositiveInt(
  process.env.NEXT_PUBLIC_VERIFY_TIMEOUT_MS,
  60_000,
);
