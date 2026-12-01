// Kiểu dữ liệu theo Thỏa thuận API v1.2 giữa frontend và backend.

import type { Order, OrderCategory, OrderStatus, ShopBadge } from "../orders";

export type UserRole = "buyer" | "seller" | "admin";

export type User = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  shopName?: string;
  phone?: string;
  address?: string;
};

export type Session = {
  user: User;
  tokenType?: string;
  expiresAt?: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
  role: Extract<UserRole, "buyer" | "seller">;
  shopName?: string;
  address?: string;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
};

export type OrderListParams = {
  status?: OrderStatus | "all";
  q?: string;
  sellerId?: string;
  buyerId?: string;
  page?: number;
  pageSize?: number;
};

export type CreateOrderInput = {
  product: string;
  description: string;
  variant: string;
  quantity: number;
  price: number;
  shippingFee: number;
  status: OrderStatus;
  category: OrderCategory;
  shop?: string;
  shopBadge?: ShopBadge;
  sellerId?: string;
  buyerId?: string;
  buyerName?: string;
  imageUrl?: string;
  imageKey?: string;
  imageDataUrl?: string;
  productImages?: Blob[];
  returnIssues?: string[];
};

export type UpdateOrderInput = {
  status?: OrderStatus;
  returnIssues?: string[];
  description?: string;
  logisticsTitle?: string;
  logisticsNote?: string;
};

export type Challenge = {
  challenge_id: string;
  code: string;
  gesture: string;
  angle: string;
  expires_at: string;
};

export type CaptchaGuideKind =
  | "defect"
  | "peace"
  | "thumbs_up"
  | "point_defect"
  | "open_hand"
  | "ok_sign"
  | "code_angle";

export type CaptchaStep = {
  id: string;
  slotIndex: number;
  title: string;
  shortLabel: string;
  instruction: string;
  guideKind: CaptchaGuideKind;
  code?: string;
};

export type Verdict = "TRUSTED" | "NEED_MORE_EVIDENCE" | "SUSPECTED_FAKE";

export type RecommendedAction = "REFUND" | "REQUEST_MORE_PHOTOS" | "HUMAN_REVIEW";

export type SignalId =
  | "challenge"
  | "product_match"
  | "angle_consistency"
  | "damage_plausibility"
  | "forensics";

export type SignalStatus = "pass" | "warn" | "fail" | "not_applicable";

export type Region = {
  image_index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
};

export type Signal = {
  id: SignalId;
  label: string;
  weight: number;
  score: number;
  status: SignalStatus;
  detail: string;
  regions?: Region[];
};

export type ClaimResult = {
  verdict: Verdict;
  score: number;
  summary: string;
  explanation: string;
  recommended_action: RecommendedAction;
  suggested_reply: string;
  signals: Signal[];
};

export type CapturedPhoto = {
  blob: Blob;
  url: string;
  capturedAt: string;
  source: "camera" | "demo";
};

export type VerifyClaimInput = {
  challengeId: string;
  orderId: string;
  description: string;
  photos: CapturedPhoto[];
};

export type ClaimStatus =
  | "processing"
  | "pending_review"
  | "approved"
  | "rejected"
  | "retake_requested"
  | "failed";

export type ClaimSource = "live" | "demo" | "eval";

export type SellerDecision = "pending" | "approved" | "rejected" | "retake_requested";

export type ClaimEvidenceSnapshot = {
  imageIndex?: number;
  url: string;
  label: string;
  capturedAt: string;
};

export type Claim = {
  claimId: string;
  orderId: string;
  status: ClaimStatus;
  source?: ClaimSource;
  buyerId: string;
  buyerName: string;
  description: string;
  result: ClaimResult | null;
  submittedAt: string;
  evidencePhotos: ClaimEvidenceSnapshot[];
  sellerDecision: SellerDecision;
  sellerNote?: string;
  decidedBy?: string;
  decidedAt?: string;
  requestId?: string;
  latencyMs?: number;
};

export type SubmittedClaimRecord = Claim;

export type ClaimListParams = {
  scope?: "seller" | "buyer" | "all";
  status?: ClaimStatus | "all";
  sellerDecision?: SellerDecision | "all";
  source?: ClaimSource | "all";
  orderId?: string;
  page?: number;
  pageSize?: number;
};

export type VerificationJob = {
  kind: "processing";
  claimId: string;
  status: "processing" | "queued";
  pollAfterMs?: number;
  message?: string;
};

export type VerificationCompleted = {
  kind: "completed";
  claimId?: string;
  result: ClaimResult;
  claim?: Claim;
};

export type VerifyClaimOutcome = VerificationCompleted | VerificationJob;

export type DecisionInput = {
  decision: Exclude<SellerDecision, "pending">;
  note?: string;
};

export type DecisionResponse = {
  claim: Claim;
  order?: Order;
};

export type DemoCase = {
  caseId: string;
  title: string;
  description: string;
  orderId: string;
  thumbnailUrl: string;
};

export type HealthStatus = {
  status: string;
  version: string;
  db: "ok" | "error" | string;
};

export type ProductUploadResult = {
  url: string;
  key?: string;
};

export type ApiErrorObject = {
  code?: string;
  message?: string;
  details?: Record<string, unknown> | null;
  request_id?: string;
  requestId?: string;
};

export type ApiErrorPayload = {
  error?: string | ApiErrorObject;
  code?: string;
  message?: string;
  detail?: string;
  details?: Record<string, unknown> | null;
  request_id?: string;
  requestId?: string;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status?: number,
    public requestId?: string,
    public details?: Record<string, unknown> | null,
    public retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
