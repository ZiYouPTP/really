// Kho dữ liệu demo cục bộ, chỉ dùng khi isMockApi === true (NEXT_PUBLIC_API_BASE_URL để trống).
// Tuyệt đối không dùng làm nguồn dữ liệu nghiệp vụ khi kết nối backend thật.

import {
  SEED_ACCOUNTS,
  toSessionUser,
  type Account,
  type SessionUser,
  type UserRole,
} from "../auth";
import { blobToCompactDataUrl } from "../image-utils";
import {
  DEFAULT_ISSUES_BY_CATEGORY,
  DEFAULT_LOGISTICS,
  SEED_ORDERS,
  type Order,
  type OrderStatus,
} from "../orders";
import type {
  CaptchaStep,
  CapturedPhoto,
  Claim,
  ClaimEvidenceSnapshot,
  ClaimListParams,
  ClaimResult,
  ClaimStatus,
  CreateOrderInput,
  DecisionInput,
  DecisionResponse,
  OrderListParams,
  Paginated,
  RegisterInput,
  SellerDecision,
  UpdateOrderInput,
} from "./types";
import { ApiError } from "./types";

const MOCK_STORAGE_KEYS = {
  accounts: "really:accounts:v1",
  session: "really:session:v1",
  orders: "really:orders:v1",
  claims: "really:claims:v1",
  lastResult: "really:last-result:v1",
} as const;

const MOCK_STORE_EVENT = "really:mock-store-update";

type StoredDemoAccount = Omit<Account, "password"> & {
  passwordDigest: string;
};

export type MockSavedLastResult = {
  claimId?: string;
  orderId?: string;
  description: string;
  steps: CaptchaStep[];
  result?: ClaimResult;
};

function hashDemoSecret(secret: string): string {
  // Băm nhẹ đồng bộ chỉ để tránh lưu mật khẩu thô trong localStorage ở mock mode.
  let h = 2166136261;
  for (let i = 0; i < secret.length; i += 1) {
    h ^= secret.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `demo_${(h >>> 0).toString(16)}`;
}

const SEED_ACCOUNTS_SAFE: StoredDemoAccount[] = SEED_ACCOUNTS.map((acc) => ({
  ...toSessionUser(acc),
  passwordDigest: hashDemoSecret(acc.password),
}));

export const MOCK_PUBLIC_ACCOUNTS: SessionUser[] = SEED_ACCOUNTS.map(toSessionUser);

export const SEED_MOCK_CLAIMS: Claim[] = [
  {
    claimId: "clm_seed_240081",
    orderId: "DH-240081",
    status: "pending_review",
    buyerId: "acc_buyer_1",
    buyerName: "Nguyễn Minh Quân",
    description: "Hoa bị dập cánh và héo một nửa bó khi mở hộp giao hỏa tốc",
    submittedAt: "2026-11-25T09:18:00.000Z",
    sellerDecision: "pending",
    evidencePhotos: [],
    result: {
      verdict: "TRUSTED",
      score: 88,
      summary: "Cả 3 ảnh CAPTCHA khớp thử thách và đúng sản phẩm bó hoa của shop",
      explanation:
        "Ảnh chụp trực tiếp trong thời hạn 120 giây, thấy rõ cánh hoa dập, cử chỉ tay và mã phiên xác thực.",
      recommended_action: "REFUND",
      suggested_reply:
        "Chào bạn, shop đã xác nhận tình trạng hoa bị dập trong quá trình giao hỏa tốc. Shop duyệt hoàn tiền đơn hàng ngay hôm nay.",
      signals: [
        {
          id: "challenge",
          label: "Đúng thử thách",
          weight: 40,
          score: 94,
          status: "pass",
          detail: "Thấy rõ mã 518 và cử chỉ giơ 2 ngón tay cạnh bó hoa",
        },
        {
          id: "product_match",
          label: "Khớp sản phẩm gốc",
          weight: 25,
          score: 90,
          status: "pass",
          detail: "Giấy gói kraft và loại hồng đỏ khớp ảnh gốc của shop",
        },
        {
          id: "angle_consistency",
          label: "Nhất quán giữa các góc",
          weight: 15,
          score: 84,
          status: "pass",
          detail: "Ba góc chụp cho thấy cùng phần hoa bị dập ở viền bó",
        },
        {
          id: "damage_plausibility",
          label: "Vết hỏng hợp lý",
          weight: 10,
          score: 80,
          status: "pass",
          detail: "Độ rũ cánh và ánh sáng tự nhiên phù hợp lỗi vận chuyển",
        },
        {
          id: "forensics",
          label: "Pháp y ảnh",
          weight: 10,
          score: 82,
          status: "pass",
          detail: "Không phát hiện dấu vết chỉnh sửa hay tạo bằng AI",
        },
      ],
    },
  },
];

const memoryFallback = new Map<string, string>();

function readRawStorage(key: string): string | null {
  try {
    if (typeof window === "undefined") return memoryFallback.get(key) ?? null;
    return localStorage.getItem(key) ?? memoryFallback.get(key) ?? null;
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function createCachedReader<T>(
  key: string,
  fallback: T,
  normalize?: (raw: unknown) => T,
): () => T {
  let cache: { raw: string | null; value: T } = { raw: "__init__", value: fallback };
  return () => {
    const raw = readRawStorage(key);
    if (raw !== cache.raw) {
      let parsed = fallback;
      if (raw) {
        try {
          const decoded: unknown = JSON.parse(raw);
          parsed = normalize ? normalize(decoded) : (decoded as T);
        } catch {
          parsed = fallback;
        }
      }
      cache = { raw, value: parsed };
    }
    return cache.value;
  };
}

function writeMockStorage<T>(key: string, value: T): void {
  const serialized = JSON.stringify(value);
  memoryFallback.set(key, serialized);
  try {
    if (typeof window !== "undefined") {
      localStorage.setItem(key, serialized);
    }
  } catch {
    // Dự phòng bằng memoryFallback trên WebView.
  }
}

function removeMockStorage(key: string): void {
  memoryFallback.delete(key);
  try {
    if (typeof window !== "undefined") {
      localStorage.removeItem(key);
    }
  } catch {
    // Bỏ qua.
  }
}

export function notifyMockStoreChanged(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(MOCK_STORE_EVENT));
    }
  } catch {
    // Bỏ qua.
  }
}

export function subscribeMockStore(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(MOCK_STORE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(MOCK_STORE_EVENT, onChange);
  };
}

function normalizeStoredAccounts(raw: unknown): StoredDemoAccount[] {
  if (!Array.isArray(raw)) return SEED_ACCOUNTS_SAFE;
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => {
      const existingDigest =
        typeof item.passwordDigest === "string"
          ? item.passwordDigest
          : typeof item.password === "string"
            ? hashDemoSecret(item.password)
            : hashDemoSecret("123456");
      return {
        id: String(item.id ?? `acc_${Date.now()}`),
        email: String(item.email ?? ""),
        name: String(item.name ?? "Người dùng"),
        role:
          item.role === "seller" || item.role === "admin" || item.role === "buyer"
            ? item.role
            : "buyer",
        shopName: typeof item.shopName === "string" ? item.shopName : undefined,
        phone: typeof item.phone === "string" ? item.phone : undefined,
        address: typeof item.address === "string" ? item.address : undefined,
        passwordDigest: existingDigest,
      };
    });
}

function normalizeEvidenceSnapshots(raw: unknown): ClaimEvidenceSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item, idx) => ({
      url: typeof item.url === "string" ? item.url : "",
      label: typeof item.label === "string" ? item.label : `Ảnh ${idx + 1}`,
      capturedAt: typeof item.capturedAt === "string" ? item.capturedAt : "",
    }))
    .filter((item) => item.url !== "");
}

function normalizeStoredClaims(raw: unknown): Claim[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "object" && raw !== null
      ? Object.values(raw as Record<string, unknown>)
      : SEED_MOCK_CLAIMS;

  return (list as Array<Record<string, unknown>>)
    .filter((item) => typeof item === "object" && item !== null && typeof item.orderId === "string")
    .map((item): Claim => {
      const sellerDecision: SellerDecision =
        item.sellerDecision === "approved" ||
        item.sellerDecision === "rejected" ||
        item.sellerDecision === "retake_requested"
          ? item.sellerDecision
          : "pending";
      const status: ClaimStatus =
        sellerDecision === "approved"
          ? "approved"
          : sellerDecision === "rejected"
            ? "rejected"
            : sellerDecision === "retake_requested"
              ? "retake_requested"
              : "pending_review";
      return {
        claimId:
          typeof item.claimId === "string" && item.claimId
            ? item.claimId
            : `clm_${String(item.orderId).replace(/[^a-zA-Z0-9]/g, "")}`,
        orderId: String(item.orderId),
        status,
        buyerId: typeof item.buyerId === "string" ? item.buyerId : "acc_buyer_1",
        buyerName: typeof item.buyerName === "string" ? item.buyerName : "Nguyễn Minh Quân",
        description: typeof item.description === "string" ? item.description : "",
        result: (item.result as ClaimResult | null) ?? null,
        submittedAt:
          typeof item.submittedAt === "string" ? item.submittedAt : new Date().toISOString(),
        evidencePhotos: normalizeEvidenceSnapshots(item.evidencePhotos),
        sellerDecision,
        sellerNote: typeof item.sellerNote === "string" ? item.sellerNote : undefined,
        decidedBy: typeof item.decidedBy === "string" ? item.decidedBy : undefined,
        decidedAt: typeof item.decidedAt === "string" ? item.decidedAt : undefined,
      };
    })
    .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
}

const SEED_IMAGE_MAP: Record<string, string> = Object.fromEntries(
  SEED_ORDERS.filter((o) => o.imageDataUrl).map((o) => [o.id, o.imageDataUrl as string]),
);

const readStoredAccounts = createCachedReader<StoredDemoAccount[]>(
  MOCK_STORAGE_KEYS.accounts,
  SEED_ACCOUNTS_SAFE,
  normalizeStoredAccounts,
);
export const readMockSession = createCachedReader<SessionUser | null>(
  MOCK_STORAGE_KEYS.session,
  null,
);
const readRawMockOrders = createCachedReader<Order[]>(MOCK_STORAGE_KEYS.orders, SEED_ORDERS);

export const readMockOrders = (() => {
  let lastSource: Order[] | null = null;
  let lastMerged: Order[] = SEED_ORDERS;
  return () => {
    const raw = readRawMockOrders();
    if (raw === lastSource) return lastMerged;
    lastSource = raw;
    lastMerged = raw.map((order) => {
      const seedImage = SEED_IMAGE_MAP[order.id];
      const imageUrl = order.imageUrl || order.imageDataUrl || seedImage;
      return imageUrl && (!order.imageUrl || !order.imageDataUrl)
        ? { ...order, imageUrl, imageDataUrl: imageUrl }
        : order;
    });
    return lastMerged;
  };
})();

export const readMockClaims = createCachedReader<Claim[]>(
  MOCK_STORAGE_KEYS.claims,
  SEED_MOCK_CLAIMS,
  normalizeStoredClaims,
);

export const readMockLastResult = createCachedReader<MockSavedLastResult | null>(
  MOCK_STORAGE_KEYS.lastResult,
  null,
);

export const readMockPublicAccounts = (() => {
  let lastRaw: StoredDemoAccount[] | null = null;
  let cached: SessionUser[] = MOCK_PUBLIC_ACCOUNTS;
  return (): SessionUser[] => {
    const raw = readStoredAccounts();
    if (raw === lastRaw) return cached;
    lastRaw = raw;
    cached = raw.map((item) => ({
      id: item.id,
      email: item.email,
      name: item.name,
      role: item.role,
      shopName: item.shopName,
      phone: item.phone,
      address: item.address,
    }));
    return cached;
  };
})();

function toUser(acc: StoredDemoAccount): SessionUser {
  return {
    id: acc.id,
    email: acc.email,
    name: acc.name,
    role: acc.role,
    shopName: acc.shopName,
    phone: acc.phone,
    address: acc.address,
  };
}

function todayFormatted(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function plusDaysFormatted(days: number): string {
  const target = new Date(Date.now() + days * 86_400_000);
  const dd = String(target.getDate()).padStart(2, "0");
  const mm = String(target.getMonth() + 1).padStart(2, "0");
  const yyyy = target.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export async function mockAuthLogin(email: string, password: string): Promise<SessionUser> {
  const normalized = email.trim().toLowerCase();
  const found = readStoredAccounts().find((acc) => acc.email.toLowerCase() === normalized);
  if (!found || found.passwordDigest !== hashDemoSecret(password)) {
    throw new ApiError("Email hoặc mật khẩu chưa đúng", "invalid_credentials", 401);
  }
  const user = toUser(found);
  writeMockStorage(MOCK_STORAGE_KEYS.session, user);
  notifyMockStoreChanged();
  return user;
}

export function mockLoginAsDemo(role: UserRole): SessionUser {
  const list = readStoredAccounts();
  const found = list.find((acc) => acc.role === role) ?? SEED_ACCOUNTS_SAFE.find((a) => a.role === role);
  if (!found) {
    throw new ApiError("Không tìm thấy tài khoản demo", "not_found", 404);
  }
  const user = toUser(found);
  writeMockStorage(MOCK_STORAGE_KEYS.session, user);
  notifyMockStoreChanged();
  return user;
}

export async function mockAuthRegister(input: RegisterInput): Promise<SessionUser> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail.includes("@") || input.password.length < 4 || !input.name.trim()) {
    throw new ApiError(
      "Vui lòng nhập đầy đủ họ tên, email hợp lệ và mật khẩu từ 4 ký tự",
      "validation_error",
      400,
    );
  }
  const list = readStoredAccounts();
  if (list.some((acc) => acc.email.toLowerCase() === normalizedEmail)) {
    throw new ApiError("Email này đã được đăng ký", "email_taken", 409);
  }

  const created: StoredDemoAccount = {
    id: `acc_${input.role}_${Date.now().toString(36)}`,
    email: normalizedEmail,
    passwordDigest: hashDemoSecret(input.password),
    name: input.name.trim(),
    role: input.role,
    shopName:
      input.role === "seller" ? input.shopName?.trim() || `${input.name.trim()} Store` : undefined,
    phone: "(+84) 91*****88",
    address:
      input.role === "buyer" ? input.address?.trim() || "TP. Hồ Chí Minh, Việt Nam" : undefined,
  };

  writeMockStorage(MOCK_STORAGE_KEYS.accounts, [...list, created]);
  const user = toUser(created);
  writeMockStorage(MOCK_STORAGE_KEYS.session, user);
  notifyMockStoreChanged();
  return user;
}

export async function mockAuthGetMe(): Promise<SessionUser | null> {
  return readMockSession();
}

export async function mockAuthLogout(): Promise<void> {
  removeMockStorage(MOCK_STORAGE_KEYS.session);
  notifyMockStoreChanged();
}

export async function mockListOrders(params?: OrderListParams): Promise<Paginated<Order>> {
  let items = readMockOrders();
  if (params?.status && params.status !== "all") {
    items = items.filter((o) => o.status === params.status);
  }
  if (params?.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    items = items.filter(
      (o) =>
        o.product.toLowerCase().includes(q) ||
        o.shop.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        o.variant.toLowerCase().includes(q),
    );
  }
  return {
    items,
    total: items.length,
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? Math.max(1, items.length),
    hasMore: false,
  };
}

export async function mockGetOrder(orderId: string): Promise<Order> {
  const found = readMockOrders().find((o) => o.id === orderId);
  if (!found) {
    throw new ApiError("Không tìm thấy đơn hàng này", "not_found", 404);
  }
  return found;
}

export async function mockCreateOrder(input: CreateOrderInput): Promise<Order> {
  const user = readMockSession();
  const currentOrders = readMockOrders();
  const today = todayFormatted();
  const num = Math.floor(240200 + Math.random() * 750);
  const id = `DH-${num}`;
  const logistics = DEFAULT_LOGISTICS[input.status];
  const deliveredOn =
    input.status === "delivered" || input.status === "return_review" ? today : undefined;
  const resolvedImage = input.imageUrl || input.imageDataUrl;

  const created: Order = {
    id,
    product: input.product.trim(),
    description: input.description.trim(),
    variant: input.variant.trim() || "Phiên bản tiêu chuẩn",
    quantity: Math.max(1, input.quantity || 1),
    shop: input.shop?.trim() || user?.shopName || "Really Official Store",
    shopBadge: input.shopBadge ?? "Star Shop",
    sellerId: input.sellerId || user?.id || "acc_seller_1",
    buyerId: input.buyerId || "*",
    buyerName: input.buyerName || "Nguyễn Minh Quân",
    imageUrl: resolvedImage,
    imageUrls: resolvedImage ? [resolvedImage] : undefined,
    imageKey: input.imageKey,
    imageDataUrl: resolvedImage,
    price: input.price,
    shippingFee: input.shippingFee,
    totalPrice: input.price * Math.max(1, input.quantity || 1) + input.shippingFee,
    status: input.status,
    orderedOn: today,
    deliveredOn,
    returnDeadline: deliveredOn ? plusDaysFormatted(15) : undefined,
    logisticsTitle: `${today.slice(0, 5)} ${logistics.title}`,
    logisticsNote: logistics.note,
    paymentMethod: "MoMo",
    recipient: {
      name: input.buyerName || "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Đổi ý", "Trả hàng miễn phí"],
    returnIssues:
      input.returnIssues && input.returnIssues.length > 0
        ? input.returnIssues
        : DEFAULT_ISSUES_BY_CATEGORY[input.category],
    canRefund: input.status === "delivered",
    category: input.category,
  };

  writeMockStorage(MOCK_STORAGE_KEYS.orders, [created, ...currentOrders]);
  notifyMockStoreChanged();
  return created;
}

export async function mockUpdateOrder(orderId: string, input: UpdateOrderInput): Promise<Order> {
  const currentOrders = readMockOrders();
  const target = currentOrders.find((o) => o.id === orderId);
  if (!target) {
    throw new ApiError("Không tìm thấy đơn hàng để cập nhật", "not_found", 404);
  }

  const today = todayFormatted();
  const nextStatus = input.status ?? target.status;
  const logistics = DEFAULT_LOGISTICS[nextStatus];
  const isDelivered = nextStatus === "delivered";

  const cleanedIssues =
    input.returnIssues !== undefined
      ? Array.from(new Set(input.returnIssues.map((tag) => tag.trim()).filter(Boolean)))
      : target.returnIssues;

  const updated: Order = {
    ...target,
    status: nextStatus,
    deliveredOn: isDelivered ? target.deliveredOn || today : target.deliveredOn,
    returnDeadline: isDelivered ? target.returnDeadline || plusDaysFormatted(15) : target.returnDeadline,
    canRefund: nextStatus === "delivered",
    logisticsTitle:
      input.logisticsTitle ?? (input.status ? `${today.slice(0, 5)} ${logistics.title}` : target.logisticsTitle),
    logisticsNote: input.logisticsNote ?? (input.status ? logistics.note : target.logisticsNote),
    description: input.description ?? target.description,
    returnIssues: cleanedIssues && cleanedIssues.length > 0 ? cleanedIssues : target.returnIssues,
  };

  writeMockStorage(
    MOCK_STORAGE_KEYS.orders,
    currentOrders.map((o) => (o.id === orderId ? updated : o)),
  );
  notifyMockStoreChanged();
  return updated;
}

export async function mockDeleteOrder(orderId: string): Promise<void> {
  const currentOrders = readMockOrders();
  writeMockStorage(
    MOCK_STORAGE_KEYS.orders,
    currentOrders.filter((o) => o.id !== orderId),
  );
  notifyMockStoreChanged();
}

export async function mockListClaims(params?: ClaimListParams): Promise<Paginated<Claim>> {
  let list = readMockClaims();
  if (params?.orderId) {
    list = list.filter((c) => c.orderId === params.orderId);
  }
  if (params?.sellerDecision && params.sellerDecision !== "all") {
    list = list.filter((c) => c.sellerDecision === params.sellerDecision);
  }
  return {
    items: list,
    total: list.length,
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? Math.max(1, list.length),
    hasMore: false,
  };
}

export async function mockGetClaim(claimId: string): Promise<Claim> {
  const found = readMockClaims().find(
    (c) => c.claimId === claimId || c.orderId === claimId,
  );
  if (!found) {
    throw new ApiError("Không tìm thấy hồ sơ khiếu nại này", "not_found", 404);
  }
  return found;
}

export async function mockRecordVerifiedClaim(params: {
  orderId?: string;
  description: string;
  steps: CaptchaStep[];
  photos: CapturedPhoto[];
  result: ClaimResult;
}): Promise<string | undefined> {
  const compactThumbnails = await Promise.all(
    params.photos.map(async (photo, i) => ({
      url: await blobToCompactDataUrl(photo.blob, 420, 0.72),
      label: params.steps[i]?.shortLabel ?? `Ảnh ${i + 1}`,
      capturedAt: photo.capturedAt,
    })),
  );

  const user = readMockSession();
  const submittedAt = new Date().toISOString();
  const claimId = params.orderId
    ? `clm_${params.orderId.replace(/[^a-zA-Z0-9]/g, "")}_${Date.now().toString(36)}`
    : `clm_${Date.now().toString(36)}`;

  writeMockStorage(MOCK_STORAGE_KEYS.lastResult, {
    claimId,
    orderId: params.orderId,
    description: params.description,
    steps: params.steps,
    result: params.result,
  } satisfies MockSavedLastResult);

  if (params.orderId) {
    const newRecord: Claim = {
      claimId,
      orderId: params.orderId,
      status: "pending_review",
      buyerId: user?.id || "acc_buyer_1",
      buyerName: user?.name || "Nguyễn Minh Quân",
      description: params.description,
      result: params.result,
      submittedAt,
      evidencePhotos: compactThumbnails.filter((item) => item.url !== ""),
      sellerDecision: "pending",
    };

    const currentClaims = readMockClaims();
    writeMockStorage(MOCK_STORAGE_KEYS.claims, [newRecord, ...currentClaims]);

    const currentOrders = readMockOrders();
    const today = todayFormatted();
    const nextOrders = currentOrders.map((order) =>
      order.id === params.orderId
        ? {
            ...order,
            status: "return_review" as OrderStatus,
            logisticsTitle: `${today.slice(0, 5)} Đang xử lý hoàn tiền`,
            logisticsNote: `Đã gửi 3 ảnh CAPTCHA · Điểm AI ${params.result.score}/100`,
          }
        : order,
    );
    writeMockStorage(MOCK_STORAGE_KEYS.orders, nextOrders);
  }

  notifyMockStoreChanged();
  return claimId;
}

export async function mockDecideClaim(
  claimId: string,
  input: DecisionInput,
): Promise<DecisionResponse> {
  const user = readMockSession();
  const claims = readMockClaims();
  const existing = claims.find((c) => c.claimId === claimId || c.orderId === claimId);
  if (!existing) {
    throw new ApiError("Không tìm thấy hồ sơ khiếu nại để duyệt", "not_found", 404);
  }

  const nextClaimStatus =
    input.decision === "approved"
      ? "approved"
      : input.decision === "retake_requested"
        ? "retake_requested"
        : "rejected";

  const updatedClaim: Claim = {
    ...existing,
    status: nextClaimStatus,
    sellerDecision: input.decision,
    sellerNote: input.note?.trim() || existing.result?.suggested_reply || "",
    decidedBy: user?.shopName || user?.name || "Người bán",
    decidedAt: new Date().toISOString(),
  };

  const nextClaims = claims.map((c) => (c.claimId === existing.claimId ? updatedClaim : c));
  writeMockStorage(MOCK_STORAGE_KEYS.claims, nextClaims);

  const nextOrderStatus: OrderStatus = input.decision === "approved" ? "refunded" : "delivered";
  const currentOrders = readMockOrders();
  const today = todayFormatted();
  let updatedOrder: Order | undefined;

  const nextOrders = currentOrders.map((order) => {
    if (order.id !== existing.orderId) return order;
    const msg =
      input.decision === "approved"
        ? {
            title: `${today.slice(0, 5)} Đã duyệt hoàn tiền`,
            note: "Người bán đã chấp nhận yêu cầu hoàn tiền",
          }
        : input.decision === "retake_requested"
          ? {
              title: `${today.slice(0, 5)} Yêu cầu chụp lại CAPTCHA`,
              note: "Người bán cần thêm ảnh rõ hơn để đối chiếu",
            }
          : {
              title: `${today.slice(0, 5)} Từ chối hoàn tiền`,
              note: input.note?.trim() || "Ảnh gửi chưa đủ điều kiện hoàn trả",
            };

    updatedOrder = {
      ...order,
      status: nextOrderStatus,
      canRefund: input.decision !== "approved",
      logisticsTitle: msg.title,
      logisticsNote: msg.note,
    };
    return updatedOrder;
  });

  writeMockStorage(MOCK_STORAGE_KEYS.orders, nextOrders);
  notifyMockStoreChanged();
  return { claim: updatedClaim, order: updatedOrder };
}

export function mockClearLastResult(): void {
  removeMockStorage(MOCK_STORAGE_KEYS.lastResult);
  notifyMockStoreChanged();
}

export function mockResetDemoData(): void {
  writeMockStorage(MOCK_STORAGE_KEYS.orders, SEED_ORDERS);
  writeMockStorage(MOCK_STORAGE_KEYS.claims, SEED_MOCK_CLAIMS);
  removeMockStorage(MOCK_STORAGE_KEYS.lastResult);
  notifyMockStoreChanged();
}
