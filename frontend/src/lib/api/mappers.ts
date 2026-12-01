// Hàm ánh xạ dữ liệu snake_case (v1.2) <-> camelCase và kiểm tra schema tại API boundary.

import {
  DEFAULT_ISSUES_BY_CATEGORY,
  DEFAULT_LOGISTICS,
  ORDER_STATUS_LABEL,
  type Order,
  type OrderCategory,
  type OrderStatus,
  type ShopBadge,
} from "../orders";
import {
  ApiError,
  type Challenge,
  type Claim,
  type ClaimEvidenceSnapshot,
  type ClaimResult,
  type ClaimSource,
  type ClaimStatus,
  type DecisionResponse,
  type DemoCase,
  type Paginated,
  type RecommendedAction,
  type Region,
  type SellerDecision,
  type Session,
  type Signal,
  type SignalId,
  type SignalStatus,
  type User,
  type UserRole,
  type Verdict,
  type VerifyClaimOutcome,
} from "./types";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(obj: JsonRecord, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return undefined;
}

function readNumber(obj: JsonRecord, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function readBoolean(obj: JsonRecord, ...keys: string[]): boolean | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "boolean") return val;
  }
  return undefined;
}

function readStringArray(obj: JsonRecord, ...keys: string[]): string[] | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (Array.isArray(val)) {
      return val.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    }
  }
  return undefined;
}

const VALID_ROLES = new Set<UserRole>(["buyer", "seller", "admin"]);
const VALID_CATEGORIES = new Set<OrderCategory>([
  "cup",
  "pants",
  "shirt",
  "powerbank",
  "flower",
  "headphones",
]);
const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  "pending",
  "shipping",
  "delivered",
  "return_review",
  "refunded",
  "cancelled",
]);
const VALID_VERDICTS = new Set<Verdict>(["TRUSTED", "NEED_MORE_EVIDENCE", "SUSPECTED_FAKE"]);
const VALID_ACTIONS = new Set<RecommendedAction>(["REFUND", "REQUEST_MORE_PHOTOS", "HUMAN_REVIEW"]);
const VALID_SIGNAL_IDS = new Set<SignalId>([
  "challenge",
  "product_match",
  "angle_consistency",
  "damage_plausibility",
  "forensics",
]);
const VALID_SIGNAL_STATUS = new Set<SignalStatus>(["pass", "warn", "fail", "not_applicable"]);
const VALID_SELLER_DECISIONS = new Set<SellerDecision>([
  "pending",
  "approved",
  "rejected",
  "retake_requested",
]);
const VALID_CLAIM_STATUSES = new Set<ClaimStatus>([
  "processing",
  "pending_review",
  "approved",
  "rejected",
  "retake_requested",
  "failed",
]);
const VALID_CLAIM_SOURCES = new Set<ClaimSource>(["live", "demo", "eval"]);

const DEFAULT_EVIDENCE_LABELS = ["Cận chỗ hỏng", "Cử chỉ tay", "Mã + góc chụp"];

function normalizeDateLabel(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return raw;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return raw;
  const d = new Date(parsed);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function mapApiUserToUser(raw: unknown): User {
  if (!isRecord(raw)) {
    throw new ApiError("Dữ liệu người dùng không hợp lệ", "invalid_response");
  }
  const source = isRecord(raw.user) ? raw.user : raw;
  const id = readString(source, "id", "user_id");
  const email = readString(source, "email");
  const name = readString(source, "name", "full_name") ?? email ?? "Người dùng";
  const rawRole = readString(source, "role");
  const role: UserRole =
    rawRole && VALID_ROLES.has(rawRole as UserRole) ? (rawRole as UserRole) : "buyer";

  if (!id || !email) {
    throw new ApiError("Thiếu thông tin định danh tài khoản từ máy chủ", "invalid_response");
  }

  return {
    id,
    email,
    name,
    role,
    shopName: readString(source, "shopName", "shop_name"),
    phone: readString(source, "phone", "phone_number"),
    address: readString(source, "address", "shipping_address"),
  };
}

export function mapApiSessionToSession(raw: unknown): Session & { accessToken?: string } {
  if (!isRecord(raw)) {
    throw new ApiError("Dữ liệu phiên đăng nhập không hợp lệ", "invalid_response");
  }
  const userSource = isRecord(raw.user) ? raw.user : isRecord(raw.account) ? raw.account : raw;
  const user = mapApiUserToUser(userSource);
  return {
    user,
    accessToken: readString(raw, "access_token", "accessToken", "token"),
    tokenType: readString(raw, "token_type", "tokenType"),
    expiresAt: readString(raw, "expires_at", "expiresAt"),
  };
}

export function mapApiOrderToOrder(raw: unknown): Order {
  if (!isRecord(raw)) {
    throw new ApiError("Dữ liệu đơn hàng không hợp lệ", "invalid_response");
  }

  const id = readString(raw, "id", "order_id");
  const product = readString(raw, "product", "product_name", "title");
  if (!id || !product) {
    throw new ApiError("Đơn hàng thiếu mã đơn hoặc tên sản phẩm", "invalid_response");
  }

  const rawCategory = readString(raw, "category");
  const category: OrderCategory =
    rawCategory && VALID_CATEGORIES.has(rawCategory as OrderCategory)
      ? (rawCategory as OrderCategory)
      : "shirt";

  const rawStatus = readString(raw, "status");
  const status: OrderStatus =
    rawStatus && VALID_ORDER_STATUSES.has(rawStatus as OrderStatus)
      ? (rawStatus as OrderStatus)
      : "pending";

  const rawBadge = raw.shopBadge ?? raw.shop_badge;
  const shopBadge: ShopBadge =
    rawBadge === "Mall" || rawBadge === "Star Shop" ? rawBadge : null;

  const quantity = Math.max(1, Math.round(readNumber(raw, "quantity") ?? 1));
  const price = Math.max(0, readNumber(raw, "price", "unit_price") ?? 0);
  const shippingFee = Math.max(0, readNumber(raw, "shippingFee", "shipping_fee") ?? 0);
  const totalPrice = Math.max(
    0,
    readNumber(raw, "totalPrice", "total_price") ?? price * quantity + shippingFee,
  );

  const buyerName = readString(raw, "buyerName", "buyer_name") ?? "Khách hàng";
  const recipientObj = isRecord(raw.recipient) ? raw.recipient : null;
  const recipientPhone = recipientObj
    ? readString(recipientObj, "phone")
    : readString(raw, "buyer_phone", "phone");
  const recipientAddr = recipientObj
    ? readString(recipientObj, "address")
    : readString(raw, "shipping_address", "address");

  const recipient =
    recipientPhone || recipientAddr
      ? {
          name: (recipientObj && readString(recipientObj, "name")) ?? buyerName,
          phone: recipientPhone ?? "",
          address: recipientAddr ?? "",
        }
      : undefined;

  const logistics = DEFAULT_LOGISTICS[status];
  const returnIssues = readStringArray(raw, "returnIssues", "return_issues");
  const imageUrls = readStringArray(raw, "image_urls", "imageUrls");
  const imageUrl =
    readString(raw, "imageUrl", "image_url", "imageDataUrl", "image_data_url") ?? imageUrls?.[0];

  return {
    id,
    product,
    description: readString(raw, "description"),
    variant: readString(raw, "variant") ?? "Tiêu chuẩn",
    quantity,
    shop: readString(raw, "shop", "shop_name", "seller_name") ?? "Cửa hàng",
    shopBadge,
    sellerId: readString(raw, "sellerId", "seller_id") ?? "",
    buyerId: readString(raw, "buyerId", "buyer_id") ?? "*",
    buyerName,
    imageUrl,
    imageUrls: imageUrls ?? (imageUrl ? [imageUrl] : undefined),
    imageKey: readString(raw, "imageKey", "image_key"),
    imageDataUrl: imageUrl,
    price,
    shippingFee,
    totalPrice,
    status,
    orderedOn:
      normalizeDateLabel(readString(raw, "ordered_at", "orderedOn", "ordered_on", "created_at")) ??
      "—",
    deliveredOn: normalizeDateLabel(readString(raw, "delivered_at", "deliveredOn", "delivered_on")),
    returnDeadline: normalizeDateLabel(readString(raw, "returnDeadline", "return_deadline")),
    logisticsTitle:
      readString(raw, "logisticsTitle", "logistics_title") ?? ORDER_STATUS_LABEL[status],
    logisticsNote: readString(raw, "logisticsNote", "logistics_note") ?? logistics.note,
    paymentMethod: readString(raw, "paymentMethod", "payment_method"),
    recipient,
    policies: readStringArray(raw, "policies") ?? ["Trả hàng miễn phí"],
    returnIssues:
      returnIssues && returnIssues.length > 0
        ? returnIssues
        : DEFAULT_ISSUES_BY_CATEGORY[category],
    canRefund: readBoolean(raw, "canRefund", "can_refund") ?? status === "delivered",
    category,
  };
}

export function mapOrderListToPaginated(raw: unknown): Paginated<Order> {
  if (Array.isArray(raw)) {
    const items = raw.map(mapApiOrderToOrder);
    return {
      items,
      total: items.length,
      page: 1,
      pageSize: Math.max(1, items.length),
      hasMore: false,
    };
  }
  if (!isRecord(raw)) {
    throw new ApiError("Danh sách đơn hàng từ máy chủ không hợp lệ", "invalid_response");
  }
  const rawItems = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.orders)
      ? raw.orders
      : Array.isArray(raw.data)
        ? raw.data
        : null;

  if (!rawItems) {
    throw new ApiError("Thiếu trường danh sách đơn hàng", "invalid_response");
  }

  const items = rawItems.map(mapApiOrderToOrder);
  const total = readNumber(raw, "total", "count") ?? items.length;
  const page = Math.max(1, Math.round(readNumber(raw, "page") ?? 1));
  const pageSize = Math.max(
    1,
    Math.round(readNumber(raw, "pageSize", "page_size", "limit") ?? (items.length || 20)),
  );
  const hasMore = readBoolean(raw, "hasMore", "has_more") ?? page * pageSize < total;

  return { items, total, page, pageSize, hasMore };
}

function mapRegion(raw: unknown): Region | null {
  if (!isRecord(raw)) return null;
  const imageIndex = readNumber(raw, "image_index", "imageIndex") ?? 0;
  const x = readNumber(raw, "x") ?? 0;
  const y = readNumber(raw, "y") ?? 0;
  const w = readNumber(raw, "w", "width") ?? 0.2;
  const h = readNumber(raw, "h", "height") ?? 0.2;
  const note = readString(raw, "note", "label") ?? "";
  return { image_index: Math.max(0, Math.round(imageIndex)), x, y, w, h, note };
}

function mapSignal(raw: unknown): Signal {
  if (!isRecord(raw)) {
    throw new ApiError("Tín hiệu thẩm định AI không hợp lệ", "invalid_response");
  }
  const rawId = readString(raw, "id", "signal_id");
  const id: SignalId =
    rawId && VALID_SIGNAL_IDS.has(rawId as SignalId) ? (rawId as SignalId) : "challenge";

  const rawStatus = readString(raw, "status");
  const isNotApplicable = rawStatus === "not_applicable";
  const score = isNotApplicable
    ? 0
    : Math.max(0, Math.min(100, Math.round(readNumber(raw, "score") ?? 0)));
  const status: SignalStatus =
    rawStatus && VALID_SIGNAL_STATUS.has(rawStatus as SignalStatus)
      ? (rawStatus as SignalStatus)
      : score >= 75
        ? "pass"
        : score >= 40
          ? "warn"
          : "fail";

  const regionsRaw = Array.isArray(raw.regions) ? raw.regions : [];
  const regions = regionsRaw.map(mapRegion).filter((r): r is Region => r !== null);

  return {
    id,
    label: readString(raw, "label") ?? id,
    weight: isNotApplicable ? 0 : Math.max(0, Math.round(readNumber(raw, "weight") ?? 0)),
    score,
    status,
    detail: readString(raw, "detail", "reason") ?? "",
    regions: regions.length > 0 ? regions : undefined,
  };
}

export function mapApiResultToClaimResult(raw: unknown): ClaimResult {
  if (!isRecord(raw)) {
    throw new ApiError("Kết quả thẩm định AI không hợp lệ", "invalid_response");
  }

  const score = Math.max(0, Math.min(100, Math.round(readNumber(raw, "score", "ai_score") ?? 0)));
  const rawVerdict = readString(raw, "verdict");
  const verdict: Verdict =
    rawVerdict && VALID_VERDICTS.has(rawVerdict as Verdict)
      ? (rawVerdict as Verdict)
      : score >= 75
        ? "TRUSTED"
        : score >= 40
          ? "NEED_MORE_EVIDENCE"
          : "SUSPECTED_FAKE";

  const rawAction = readString(raw, "recommended_action", "recommendedAction");
  const recommended_action: RecommendedAction =
    rawAction && VALID_ACTIONS.has(rawAction as RecommendedAction)
      ? (rawAction as RecommendedAction)
      : verdict === "TRUSTED"
        ? "REFUND"
        : verdict === "NEED_MORE_EVIDENCE"
          ? "REQUEST_MORE_PHOTOS"
          : "HUMAN_REVIEW";

  const signalsRaw = Array.isArray(raw.signals) ? raw.signals : [];

  return {
    verdict,
    score,
    summary: readString(raw, "summary") ?? "Đã hoàn tất phân tích bộ ảnh khiếu nại",
    explanation: readString(raw, "explanation") ?? "",
    recommended_action,
    suggested_reply: readString(raw, "suggested_reply", "suggestedReply") ?? "",
    signals: signalsRaw.map(mapSignal),
  };
}

function mapEvidencePhotos(raw: unknown): ClaimEvidenceSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const list = raw
    .map((item, idx): ClaimEvidenceSnapshot | null => {
      if (typeof item === "string" && item.trim()) {
        return {
          imageIndex: idx,
          url: item.trim(),
          label: DEFAULT_EVIDENCE_LABELS[idx] ?? `Ảnh ${idx + 1}`,
          capturedAt: "",
        };
      }
      if (!isRecord(item)) return null;
      const url = readString(item, "url", "image_url", "src");
      if (!url) return null;
      const imageIndex = readNumber(item, "image_index", "imageIndex");
      const slot = imageIndex !== undefined ? Math.max(0, Math.round(imageIndex)) : idx;
      return {
        imageIndex: slot,
        url,
        label:
          readString(item, "label", "step_label") ??
          DEFAULT_EVIDENCE_LABELS[slot] ??
          `Ảnh ${slot + 1}`,
        capturedAt: readString(item, "capturedAt", "captured_at") ?? "",
      };
    })
    .filter((item): item is ClaimEvidenceSnapshot => item !== null);

  return list.sort((a, b) => (a.imageIndex ?? 0) - (b.imageIndex ?? 0));
}

function deriveClaimStatus(decision: SellerDecision, rawStatus?: string): ClaimStatus {
  if (rawStatus && VALID_CLAIM_STATUSES.has(rawStatus as ClaimStatus)) {
    return rawStatus as ClaimStatus;
  }
  if (decision === "approved") return "approved";
  if (decision === "rejected") return "rejected";
  if (decision === "retake_requested") return "retake_requested";
  return "pending_review";
}

export function mapApiClaimToSubmittedClaim(raw: unknown): Claim {
  if (!isRecord(raw)) {
    throw new ApiError("Dữ liệu khiếu nại từ máy chủ không hợp lệ", "invalid_response");
  }

  const claimId = readString(raw, "claimId", "claim_id", "id");
  const orderId = readString(raw, "orderId", "order_id");
  if (!orderId) {
    throw new ApiError("Khiếu nại thiếu mã đơn hàng", "invalid_response");
  }

  const rawDecision = readString(raw, "sellerDecision", "seller_decision");
  const rawStatus = readString(raw, "status");
  const sellerDecision: SellerDecision =
    rawDecision && VALID_SELLER_DECISIONS.has(rawDecision as SellerDecision)
      ? (rawDecision as SellerDecision)
      : rawStatus === "approved" || rawStatus === "rejected" || rawStatus === "retake_requested"
        ? (rawStatus as SellerDecision)
        : "pending";

  const status = deriveClaimStatus(sellerDecision, rawStatus);

  const rawSource = readString(raw, "source");
  const source: ClaimSource | undefined =
    rawSource && VALID_CLAIM_SOURCES.has(rawSource as ClaimSource)
      ? (rawSource as ClaimSource)
      : undefined;

  let result: ClaimResult | null = null;
  if (isRecord(raw.result)) {
    result = mapApiResultToClaimResult(raw.result);
  } else if (
    raw.verdict !== undefined ||
    raw.score !== undefined ||
    Array.isArray(raw.signals)
  ) {
    result = mapApiResultToClaimResult(raw);
  }

  // Thỏa thuận v1.2 trả trường `evidence: [{ image_index, url, captured_at }]`,
  // đồng thời giữ fallback `evidence_photos` / `evidencePhotos` / `images`.
  const evidencePhotos = mapEvidencePhotos(
    raw.evidence ?? raw.evidencePhotos ?? raw.evidence_photos ?? raw.images ?? raw.photos,
  );

  return {
    claimId: claimId ?? `clm_${orderId}`,
    orderId,
    status,
    source,
    buyerId: readString(raw, "buyerId", "buyer_id") ?? "",
    buyerName: readString(raw, "buyerName", "buyer_name") ?? "Người mua",
    description: readString(raw, "description") ?? "",
    result,
    submittedAt:
      readString(raw, "submittedAt", "submitted_at", "created_at") ?? new Date().toISOString(),
    evidencePhotos,
    sellerDecision,
    sellerNote: readString(raw, "sellerNote", "seller_note", "decision_note"),
    decidedBy: readString(raw, "decidedBy", "decided_by"),
    decidedAt: readString(raw, "decidedAt", "decided_at"),
    requestId: readString(raw, "requestId", "request_id"),
    latencyMs: readNumber(raw, "latency_ms", "latencyMs"),
  };
}

export function mapClaimListToPaginated(raw: unknown): Paginated<Claim> {
  if (Array.isArray(raw)) {
    const items = raw.map(mapApiClaimToSubmittedClaim);
    return {
      items,
      total: items.length,
      page: 1,
      pageSize: Math.max(1, items.length),
      hasMore: false,
    };
  }
  if (!isRecord(raw)) {
    throw new ApiError("Danh sách khiếu nại từ máy chủ không hợp lệ", "invalid_response");
  }
  const rawItems = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.claims)
      ? raw.claims
      : Array.isArray(raw.data)
        ? raw.data
        : null;

  if (!rawItems) {
    throw new ApiError("Thiếu trường danh sách khiếu nại", "invalid_response");
  }

  const items = rawItems.map(mapApiClaimToSubmittedClaim);
  const total = readNumber(raw, "total", "count") ?? items.length;
  const page = Math.max(1, Math.round(readNumber(raw, "page") ?? 1));
  const pageSize = Math.max(
    1,
    Math.round(readNumber(raw, "pageSize", "page_size", "limit") ?? (items.length || 20)),
  );
  const hasMore = readBoolean(raw, "hasMore", "has_more") ?? page * pageSize < total;

  return { items, total, page, pageSize, hasMore };
}

export function mapApiChallengeToChallenge(raw: unknown): Challenge {
  if (!isRecord(raw)) {
    throw new ApiError("Dữ liệu thử thách không hợp lệ", "invalid_response");
  }
  const challenge_id = readString(raw, "challenge_id", "challengeId", "id");
  const code = readString(raw, "code");
  const gesture = readString(raw, "gesture");
  const angle = readString(raw, "angle");
  const expires_at = readString(raw, "expires_at", "expiresAt");
  if (!challenge_id || !code || !gesture || !angle || !expires_at) {
    throw new ApiError("Thiếu thông tin thử thách CAPTCHA từ máy chủ", "invalid_response");
  }
  return { challenge_id, code, gesture, angle, expires_at };
}

export function mapVerifyResponse(raw: unknown, httpStatus = 200): VerifyClaimOutcome {
  if (!isRecord(raw)) {
    throw new ApiError("Phản hồi thẩm định từ máy chủ không hợp lệ", "invalid_response");
  }

  const rawStatus = readString(raw, "status");
  const claimId = readString(raw, "claim_id", "claimId", "id");

  if (httpStatus === 202 || rawStatus === "processing" || rawStatus === "queued") {
    if (!claimId) {
      throw new ApiError(
        "Máy chủ trả trạng thái đang xử lý nhưng thiếu claim_id",
        "invalid_response",
      );
    }
    return {
      kind: "processing",
      claimId,
      status: rawStatus === "queued" ? "queued" : "processing",
      pollAfterMs: readNumber(raw, "poll_after_ms", "pollAfterMs"),
      message: readString(raw, "message"),
    };
  }

  const nestedClaimSource = isRecord(raw.claim) ? raw.claim : null;
  const hasOrderId = Boolean(readString(raw, "order_id", "orderId"));
  const claim = nestedClaimSource
    ? mapApiClaimToSubmittedClaim(nestedClaimSource)
    : hasOrderId && claimId
      ? mapApiClaimToSubmittedClaim(raw)
      : undefined;

  const resultSource = isRecord(raw.result) ? raw.result : raw;
  const result = claim?.result ?? mapApiResultToClaimResult(resultSource);

  return {
    kind: "completed",
    claimId: claim?.claimId ?? claimId,
    result,
    claim,
  };
}

export function mapDecisionResponse(raw: unknown): DecisionResponse {
  if (!isRecord(raw)) {
    throw new ApiError("Phản hồi quyết định hoàn tiền không hợp lệ", "invalid_response");
  }
  const claimSource = isRecord(raw.claim) ? raw.claim : raw;
  const claim = mapApiClaimToSubmittedClaim(claimSource);
  const order = isRecord(raw.order) ? mapApiOrderToOrder(raw.order) : undefined;
  return { claim, order };
}

export function mapDemoCase(raw: unknown): DemoCase {
  if (!isRecord(raw)) {
    throw new ApiError("Dữ liệu ca demo không hợp lệ", "invalid_response");
  }
  const caseId = readString(raw, "case_id", "caseId", "id");
  const title = readString(raw, "title");
  if (!caseId || !title) {
    throw new ApiError("Thiếu thông tin ca demo từ máy chủ", "invalid_response");
  }
  return {
    caseId,
    title,
    description: readString(raw, "description") ?? "",
    orderId: readString(raw, "order_id", "orderId") ?? "",
    thumbnailUrl: readString(raw, "thumbnail_url", "thumbnailUrl") ?? "/demo/shirt-defect.jpg",
  };
}

export function mapDemoCaseList(raw: unknown): DemoCase[] {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : null;
  if (!list) {
    throw new ApiError("Danh sách ca demo từ máy chủ không hợp lệ", "invalid_response");
  }
  return list.map(mapDemoCase);
}
