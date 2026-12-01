// Kiểm tra sức khỏe backend + DB (/health).

import { apiFetch } from "./client";
import { isMockApi } from "./config";
import type { HealthStatus } from "./types";

export async function checkHealth(signal?: AbortSignal): Promise<HealthStatus> {
  if (isMockApi) {
    return { status: "ok", version: "mock", db: "ok" };
  }
  return apiFetch<HealthStatus>("/health", {
    method: "GET",
    suppressUnauthorizedEvent: true,
    signal,
  });
}
