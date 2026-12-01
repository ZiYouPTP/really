// Lớp trừu tượng duy nhất quản lý Bearer access_token cho API mode theo thỏa thuận v1.2 (không dùng cookie).
// Không lưu mật khẩu hay dữ liệu nghiệp vụ vào localStorage.

const API_TOKEN_SESSION_KEY = "really:api-token:v1";

let memoryToken: string | null = null;

type UnauthorizedListener = (reason?: string) => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function getApiAccessToken(): string | null {
  if (memoryToken) return memoryToken;
  if (typeof window === "undefined") return null;
  try {
    const stored = sessionStorage.getItem(API_TOKEN_SESSION_KEY);
    if (stored) {
      memoryToken = stored;
      return stored;
    }
  } catch {
    // Bỏ qua nếu sessionStorage bị hạn chế.
  }
  return null;
}

export function setApiAccessToken(token: string | null | undefined): void {
  const normalized = token?.trim() || null;
  memoryToken = normalized;
  if (typeof window === "undefined") return;
  try {
    if (normalized) {
      sessionStorage.setItem(API_TOKEN_SESSION_KEY, normalized);
    } else {
      sessionStorage.removeItem(API_TOKEN_SESSION_KEY);
    }
  } catch {
    // Dự phòng trong memoryToken của phiên hiện tại.
  }
}

export function clearApiSession(): void {
  setApiAccessToken(null);
}

export function applyAuthHeaders(headers: Headers): void {
  const token = getApiAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
}

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function emitUnauthorized(reason?: string): void {
  clearApiSession();
  unauthorizedListeners.forEach((listener) => {
    listener(reason);
  });
}
