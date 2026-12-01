// API wrapper dùng chung theo v1.2: nối URL an toàn, timeout AbortController, Bearer token & parse nested error object.

import { API_BASE_URL, DEFAULT_API_TIMEOUT_MS, isMockApi } from "./config";
import { applyAuthHeaders, emitUnauthorized } from "./session";
import { ApiError, type ApiErrorObject, type ApiErrorPayload } from "./types";

export { isMockApi };

export type ApiRequestInit = RequestInit & {
  timeoutMs?: number;
  suppressUnauthorizedEvent?: boolean;
};

export type ApiResponseMeta<T> = {
  status: number;
  data: T;
  requestId?: string;
};

export function joinApiUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  const cleanPath = path.trim().replace(/^\/+/, "");
  if (!cleanBase) return `/${cleanPath}`;
  if (!cleanPath) return cleanBase;
  return `${cleanBase}/${cleanPath}`;
}

function defaultCodeForStatus(status: number): string {
  if (status === 400) return "invalid_request";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 409) return "invalid_state_transition";
  if (status === 410) return "challenge_expired";
  if (status === 413) return "file_too_large";
  if (status === 422) return "validation_error";
  if (status === 429) return "rate_limited";
  if (status === 503) return "verification_unavailable";
  if (status >= 500) return "internal_error";
  return `http_${status}`;
}

function defaultMessageForStatus(
  status: number,
  code: string,
  details?: Record<string, unknown> | null,
  retryAfterSeconds?: number,
): string {
  if (code === "challenge_expired" || status === 410) {
    return "Thử thách đã hết hạn. Hãy nhận thử thách mới";
  }
  if (code === "challenge_replayed") {
    return "Thử thách này đã được sử dụng. Hãy nhận thử thách mới";
  }
  if (code === "invalid_credentials") {
    return "Email hoặc mật khẩu chưa đúng";
  }
  if (status === 401) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại";
  }
  if (status === 403) {
    return "Bạn không có quyền truy cập hoặc thực hiện thao tác này";
  }
  if (status === 404) {
    if (details?.resource === "challenge") {
      return "Thử thách không tồn tại hoặc đã bị hủy. Vui lòng nhận thử thách mới";
    }
    return "Không tìm thấy dữ liệu hoặc tài nguyên không tồn tại";
  }
  if (status === 409) {
    return "Trạng thái hiện tại không cho phép thực hiện thao tác này";
  }
  if (status === 413 || code === "file_too_large" || code === "payload_too_large") {
    return "Ảnh vượt quá dung lượng cho phép (≤ 1,5 MB/ảnh, tổng ≤ 5 MB). Hãy chụp lại";
  }
  if (status === 422 || code === "validation_error") {
    return "Dữ liệu hoặc định dạng ảnh chưa hợp lệ. Vui lòng kiểm tra lại";
  }
  if (status === 429 || code === "rate_limited") {
    return retryAfterSeconds
      ? `Bạn thao tác quá nhanh. Vui lòng chờ ${retryAfterSeconds} giây rồi thử lại`
      : "Bạn thao tác quá nhanh. Vui lòng thử lại sau giây lát";
  }
  if (status === 503 || code === "verification_unavailable") {
    return "Dịch vụ thẩm định AI đang bận hoặc tạm quá tải. Vui lòng thử lại";
  }
  if (status >= 500) {
    return "Máy chủ gặp sự cố. Vui lòng thử lại sau";
  }
  return "Yêu cầu tới máy chủ không thành công";
}

function isApiErrorObject(value: unknown): value is ApiErrorObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function parseApiError(res: Response): Promise<ApiError> {
  const headerRequestId =
    res.headers.get("x-request-id")?.trim() ||
    res.headers.get("x-amzn-requestid")?.trim() ||
    undefined;

  const rawRetryAfter = res.headers.get("retry-after")?.trim();
  const parsedRetryAfter = rawRetryAfter ? Number(rawRetryAfter) : NaN;
  const retryAfterSeconds =
    Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0
      ? Math.ceil(parsedRetryAfter)
      : undefined;

  let payload: ApiErrorPayload | null = null;
  try {
    const text = await res.text();
    if (text) {
      payload = JSON.parse(text) as ApiErrorPayload;
    }
  } catch {
    payload = null;
  }

  // Hỗ trợ định dạng v1.2 nested `{ error: { code, message, details, request_id } }`
  // và fallback định dạng phẳng `{ error, code, message, request_id }`.
  const nestedError = payload && isApiErrorObject(payload.error) ? payload.error : null;

  const code =
    nestedError?.code?.trim() ||
    (typeof payload?.error === "string" ? payload.error.trim() : undefined) ||
    payload?.code?.trim() ||
    defaultCodeForStatus(res.status);

  const details =
    nestedError?.details ??
    (payload?.details && typeof payload.details === "object" ? payload.details : null);

  const rawMessage =
    nestedError?.message?.trim() ||
    payload?.message?.trim() ||
    payload?.detail?.trim() ||
    defaultMessageForStatus(res.status, code, details, retryAfterSeconds);

  const requestId =
    nestedError?.request_id?.trim() ||
    nestedError?.requestId?.trim() ||
    payload?.request_id?.trim() ||
    payload?.requestId?.trim() ||
    headerRequestId;

  return new ApiError(rawMessage, code, res.status, requestId, details, retryAfterSeconds);
}

export function formatApiErrorDisplay(
  err: unknown,
  fallback = "Đã xảy ra lỗi. Vui lòng thử lại",
): {
  message: string;
  requestId?: string;
  status?: number;
  code?: string;
  retryAfterSeconds?: number;
} {
  if (err instanceof ApiError) {
    return {
      message: err.message,
      requestId: err.requestId,
      status: err.status,
      code: err.code,
      retryAfterSeconds: err.retryAfterSeconds,
    };
  }
  if (err instanceof Error && err.message.trim()) {
    return { message: err.message.trim() };
  }
  return { message: fallback };
}

function linkAbortSignals(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

export async function apiFetchDetailed<T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<ApiResponseMeta<T>> {
  if (isMockApi) {
    throw new ApiError(
      "Không thể gọi trực tiếp HTTP khi đang ở chế độ API giả lập",
      "mock_mode_enabled",
    );
  }

  const {
    timeoutMs = DEFAULT_API_TIMEOUT_MS,
    suppressUnauthorizedEvent = false,
    signal: externalSignal,
    headers: rawHeaders,
    body,
    ...restInit
  } = init;

  const headers = new Headers(rawHeaders);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  if (isFormData) {
    // Luôn để trình duyệt tự sinh multipart boundary khi gửi FormData.
    headers.delete("Content-Type");
  } else if (body !== undefined && body !== null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  applyAuthHeaders(headers);

  const url = joinApiUrl(API_BASE_URL, path);
  const { signal, didTimeout, cleanup } = linkAbortSignals(externalSignal ?? undefined, timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      ...restInit,
      body,
      headers,
      signal,
    });
  } catch (err) {
    cleanup();
    if (didTimeout()) {
      throw new ApiError("Yêu cầu quá thời gian chờ. Vui lòng thử lại", "request_timeout");
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Đã hủy yêu cầu tới máy chủ", "request_aborted");
    }
    throw new ApiError("Không thể kết nối đến máy chủ. Kiểm tra mạng và thử lại", "network_error");
  }

  cleanup();

  const requestId =
    res.headers.get("x-request-id")?.trim() ||
    res.headers.get("x-amzn-requestid")?.trim() ||
    undefined;

  if (!res.ok) {
    const apiErr = await parseApiError(res);
    if (res.status === 401 && !suppressUnauthorizedEvent) {
      emitUnauthorized(apiErr.message);
    }
    throw apiErr;
  }

  if (res.status === 204 || res.status === 205) {
    return { status: res.status, data: undefined as T, requestId };
  }

  const rawText = await res.text();
  if (!rawText) {
    return { status: res.status, data: undefined as T, requestId };
  }

  try {
    return {
      status: res.status,
      data: JSON.parse(rawText) as T,
      requestId,
    };
  } catch {
    throw new ApiError("Phản hồi từ máy chủ không phải JSON hợp lệ", "invalid_json", res.status, requestId);
  }
}

export async function apiFetch<T>(path: string, init?: ApiRequestInit): Promise<T> {
  const { data } = await apiFetchDetailed<T>(path, init);
  return data;
}
