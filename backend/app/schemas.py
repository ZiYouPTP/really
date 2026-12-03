"""Kiểu dữ liệu theo docs/api-contract.md (v1.2)."""

from typing import Literal

from pydantic import BaseModel, Field

Verdict = Literal["TRUSTED", "NEED_MORE_EVIDENCE", "SUSPECTED_FAKE"]
RecommendedAction = Literal["REFUND", "REQUEST_MORE_PHOTOS", "HUMAN_REVIEW"]
SignalId = Literal["challenge", "product_match", "angle_consistency", "damage_plausibility", "forensics"]
SignalStatus = Literal["pass", "warn", "fail", "not_applicable"]
ClaimStatus = Literal["pending_review", "approved", "rejected", "retake_requested", "failed"]
ClaimSource = Literal["live", "demo", "eval"]
SellerDecision = Literal["pending", "approved", "rejected", "retake_requested"]


OrderStatus = Literal["pending", "shipping", "delivered", "return_review", "refunded", "cancelled"]
OrderCategory = Literal["cup", "pants", "shirt", "powerbank", "flower", "headphones"]
Role = Literal["buyer", "seller", "admin"]


class Health(BaseModel):
    status: Literal["ok", "error"]
    version: str
    db: Literal["ok", "error", "skipped"]


class User(BaseModel):
    id: str
    email: str
    name: str
    role: Role
    shop_name: str | None


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


class LoginResponse(BaseModel):
    user: User
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: str


class Order(BaseModel):
    id: str
    product: str
    description: str | None
    variant: str | None
    quantity: int
    price: int
    shipping_fee: int
    total_price: int
    shop: str
    shop_badge: Literal["Mall", "Star Shop"] | None
    seller_id: str
    buyer_id: str
    buyer_name: str | None
    status: OrderStatus
    category: OrderCategory
    image_url: str | None
    image_urls: list[str]
    ordered_at: str | None
    delivered_at: str | None
    return_deadline: str | None
    return_issues: list[str]
    can_refund: bool


class OrderPage(BaseModel):
    items: list[Order]
    total: int
    page: int
    page_size: int
    has_more: bool


class ChallengeRequest(BaseModel):
    order_id: str = Field(min_length=1, max_length=40)


class Challenge(BaseModel):
    challenge_id: str
    code: str
    gesture: str
    angle: str
    expires_at: str


class Region(BaseModel):
    image_index: int = Field(ge=0, le=2)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(ge=0, le=1)
    h: float = Field(ge=0, le=1)
    note: str


class Signal(BaseModel):
    id: SignalId
    label: str
    weight: float
    score: int = Field(ge=0, le=100)
    status: SignalStatus
    detail: str
    # Luôn là mảng (có thể rỗng) để frontend không phải kiểm tra null.
    regions: list[Region] = Field(default_factory=list)


class Evidence(BaseModel):
    image_index: int = Field(ge=0, le=2)
    # URL ký hạn 10 phút (ảnh riêng tư) hoặc URL công khai (ca demo); null khi không lưu ảnh (đánh giá).
    url: str | None
    captured_at: str | None


class Claim(BaseModel):
    claim_id: str
    # damaged: hàng hỏng; wrong_item: giao sai (màu, mẫu, size, thiếu phụ kiện), luôn để shop quyết định.
    claim_type: Literal["damaged", "wrong_item"] = "damaged"
    order_id: str
    buyer_id: str
    buyer_name: str
    description: str
    status: ClaimStatus
    source: ClaimSource
    submitted_at: str
    verdict: Verdict
    score: int = Field(ge=0, le=100)
    summary: str
    explanation: str
    recommended_action: RecommendedAction
    suggested_reply: str
    signals: list[Signal]
    evidence: list[Evidence]
    seller_decision: SellerDecision
    seller_note: str | None = None
    decided_by: str | None = None
    decided_at: str | None = None


class ClaimPage(BaseModel):
    items: list[Claim]
    total: int
    page: int
    page_size: int
    has_more: bool


class DecisionRequest(BaseModel):
    decision: Literal["approved", "rejected", "retake_requested"]
    note: str | None = Field(default=None, max_length=300)


class DecisionResponse(BaseModel):
    claim: Claim
    order: Order


class DemoCase(BaseModel):
    case_id: str
    title: str
    description: str
    order_id: str
    thumbnail_url: str | None


class EvalClaim(Claim):
    latency_ms: int
