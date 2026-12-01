// Adapter xác thực theo Thỏa thuận API v1.2:
// - API mode: POST /auth/login -> Bearer access_token, GET /auth/me, logout xóa token phía client (không cookie, không gọi server).
// - Mock mode: dùng mock-store cục bộ.

import { apiFetch } from "./client";
import { isMockApi } from "./config";
import { mapApiSessionToSession, mapApiUserToUser } from "./mappers";
import { mockAuthGetMe, mockAuthLogin, mockAuthLogout, mockAuthRegister } from "./mock-store";
import { clearApiSession, getApiAccessToken, setApiAccessToken } from "./session";
import { ApiError, type RegisterInput, type User } from "./types";

export async function login(email: string, password: string): Promise<User> {
  if (isMockApi) {
    return mockAuthLogin(email, password);
  }

  const raw = await apiFetch<unknown>("/auth/login", {
    method: "POST",
    suppressUnauthorizedEvent: true,
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  });

  const session = mapApiSessionToSession(raw);
  if (session.accessToken) {
    setApiAccessToken(session.accessToken);
  }
  return session.user;
}

export async function register(input: RegisterInput): Promise<User> {
  if (isMockApi) {
    return mockAuthRegister(input);
  }

  throw new ApiError(
    "API v1.2 chỉ hỗ trợ 3 tài khoản demo có sẵn, chưa bật đăng ký tài khoản mới",
    "feature_not_supported",
    501,
  );
}

export async function getMe(): Promise<User | null> {
  if (isMockApi) {
    return mockAuthGetMe();
  }

  if (!getApiAccessToken()) {
    return null;
  }

  try {
    const raw = await apiFetch<unknown>("/auth/me", {
      method: "GET",
      suppressUnauthorizedEvent: true,
    });
    return mapApiUserToUser(raw);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearApiSession();
      return null;
    }
    throw err;
  }
}

export async function logout(): Promise<void> {
  if (isMockApi) {
    await mockAuthLogout();
    return;
  }

  // Thỏa thuận v1.2: đăng xuất là frontend xóa token, không gọi server.
  clearApiSession();
}
