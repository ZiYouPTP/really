// Adapter đơn hàng theo v1.2:
// - GET /orders, GET /orders/{order_id}
// - POST /orders gửi multipart/form-data kèm product_images (1-3 ảnh gốc đã nén <= 600KB)
// - PATCH / DELETE chỉ chạy ở mock mode (v1.2 chưa có sửa/xóa đơn ở backend thật)

import { compressImageForUpload } from "../image-utils";
import type { Order } from "../orders";
import { apiFetch } from "./client";
import { isMockApi } from "./config";
import { mapApiOrderToOrder, mapOrderListToPaginated } from "./mappers";
import {
  mockCreateOrder,
  mockDeleteOrder,
  mockGetOrder,
  mockListOrders,
  mockUpdateOrder,
} from "./mock-store";
import {
  ApiError,
  type CreateOrderInput,
  type OrderListParams,
  type Paginated,
  type UpdateOrderInput,
} from "./types";

function buildOrderQuery(params?: OrderListParams): string {
  if (!params) return "";
  const search = new URLSearchParams();
  if (params.status && params.status !== "all") search.set("status", params.status);
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.page) search.set("page", String(params.page));
  if (params.pageSize) search.set("page_size", String(params.pageSize));
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export async function listOrders(
  params?: OrderListParams,
  signal?: AbortSignal,
): Promise<Paginated<Order>> {
  if (isMockApi) {
    return mockListOrders(params);
  }
  const raw = await apiFetch<unknown>(`/orders${buildOrderQuery(params)}`, {
    method: "GET",
    signal,
  });
  return mapOrderListToPaginated(raw);
}

export async function getOrder(orderId: string, signal?: AbortSignal): Promise<Order> {
  if (isMockApi) {
    return mockGetOrder(orderId);
  }
  const raw = await apiFetch<unknown>(`/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
    signal,
  });
  return mapApiOrderToOrder(raw);
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  if (isMockApi) {
    return mockCreateOrder(input);
  }

  const rawFiles = input.productImages ?? [];
  if (rawFiles.length === 0 || rawFiles.length > 3) {
    throw new ApiError(
      "Cần tải lên từ 1 đến 3 ảnh sản phẩm gốc theo chuẩn API v1.2",
      "validation_error",
      422,
    );
  }

  const compressedImages = await Promise.all(
    rawFiles.map((file) =>
      compressImageForUpload(file, { maxDimension: 1600, maxBytes: 600 * 1024 }),
    ),
  );

  const form = new FormData();
  form.append("product", input.product.trim().slice(0, 120));
  if (input.variant.trim()) {
    form.append("variant", input.variant.trim());
  }
  if (input.description.trim()) {
    form.append("description", input.description.trim().slice(0, 1000));
  }
  form.append("category", input.category);
  form.append("price", String(Math.max(1, Math.round(input.price))));
  form.append("quantity", String(Math.max(1, Math.round(input.quantity || 1))));
  form.append("shipping_fee", String(Math.max(0, Math.round(input.shippingFee || 0))));

  if (input.returnIssues) {
    for (const issue of input.returnIssues) {
      const clean = issue.trim();
      if (clean) form.append("return_issues", clean);
    }
  }

  compressedImages.forEach((blob, idx) => {
    const ext = blob.type === "image/png" ? "png" : "jpg";
    form.append("product_images", blob, `product-${idx + 1}.${ext}`);
  });

  const raw = await apiFetch<unknown>("/orders", {
    method: "POST",
    body: form,
  });
  return mapApiOrderToOrder(raw);
}

export async function updateOrder(orderId: string, input: UpdateOrderInput): Promise<Order> {
  if (isMockApi) {
    return mockUpdateOrder(orderId, input);
  }

  throw new ApiError(
    "API v1.2 chưa hỗ trợ cập nhật đơn hàng sau khi tạo",
    "feature_not_supported",
    501,
  );
}

export async function deleteOrderApi(orderId: string): Promise<void> {
  if (isMockApi) {
    return mockDeleteOrder(orderId);
  }

  throw new ApiError(
    "API v1.2 chưa hỗ trợ xóa đơn hàng từ client",
    "feature_not_supported",
    501,
  );
}
