from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol


@dataclass
class OrderRecord:
    id: str
    status: str
    return_deadline: datetime | None
    buyer_id: str = "usr_buyer_1"
    seller_id: str = "usr_seller_1"
    product: str = ""
    description: str | None = None
    variant: str | None = None
    quantity: int = 1
    price: int = 0
    shipping_fee: int = 0
    total_price: int = 0
    shop: str = ""
    shop_badge: str | None = None
    buyer_name: str | None = None
    category: str = "cup"
    image_urls: list[str] = field(default_factory=list)
    ordered_at: datetime | None = None
    delivered_at: datetime | None = None
    return_issues: list[str] = field(default_factory=list)


@dataclass
class OrderQuery:
    """Bộ lọc đã được giới hạn theo vai ở tầng service; store chỉ áp dụng."""

    buyer_id: str | None = None
    seller_id: str | None = None
    status: str | None = None
    q: str | None = None
    offset: int = 0
    limit: int = 20


@dataclass
class ChallengeRecord:
    challenge_id: str
    order_id: str
    code: str
    gesture: str
    angle: str
    issued_at: datetime
    expires_at: datetime
    used_at: datetime | None = None
    user_id: str | None = None


@dataclass
class SignalRecord:
    signal_id: str
    label: str
    weight: float
    score: int
    status: str
    detail: str
    regions: list[dict] = field(default_factory=list)


@dataclass
class ClaimRecord:
    claim_id: str
    order_id: str
    buyer_id: str
    buyer_name: str | None
    description: str
    status: str  # pending_review | approved | rejected | retake_requested | failed
    source: str  # live | demo | eval
    submitted_at: datetime
    challenge_id: str | None = None
    verdict: str | None = None
    score: int | None = None
    summary: str | None = None
    explanation: str | None = None
    recommended_action: str | None = None
    suggested_reply: str | None = None
    # [{"image_index": 0, "path": "<claim_id>/0.jpg", "captured_at": "..."}]
    evidence: list[dict] = field(default_factory=list)
    signals: list[SignalRecord] = field(default_factory=list)
    seller_decision: str = "pending"
    seller_note: str | None = None
    decided_by: str | None = None
    decided_at: datetime | None = None
    latency_ms: int | None = None
    model_id: str | None = None
    seller_id: str | None = None  # lấy từ đơn khi đọc, không lưu ở bảng claims


@dataclass
class ClaimQuery:
    """Phạm vi theo vai đã áp ở tầng service: buyer_id hoặc seller_id."""

    buyer_id: str | None = None
    seller_id: str | None = None
    status: str | None = None
    seller_decision: str | None = None
    order_id: str | None = None
    source: str | None = None
    offset: int = 0
    limit: int = 20


@dataclass
class DemoCaseRecord:
    case_id: str
    title: str
    description: str
    order_id: str
    code: str
    gesture: str
    angle: str
    image_paths: list[str]
    thumbnail_path: str | None = None
    expected_verdict: str | None = None
    sort_order: int = 0


class StoreUnavailableError(Exception):
    """Không kết nối được nơi lưu trữ (DB lỗi, mạng lỗi)."""


class Store(Protocol):
    def ping(self) -> None:
        """Truy vấn nhẹ để kiểm tra DB; ném StoreUnavailableError nếu lỗi."""

    def get_order(self, order_id: str) -> OrderRecord | None: ...

    def list_orders(self, query: OrderQuery) -> tuple[list[OrderRecord], int]:
        """Trả (đơn của trang hiện tại, tổng số đơn khớp bộ lọc), mới đặt trước."""

    def delete_unused_challenges(self, order_id: str) -> None:
        """Vô hiệu thử thách cũ chưa dùng của cùng đơn."""

    def insert_challenge(self, challenge: ChallengeRecord) -> None: ...

    def get_challenge(self, challenge_id: str) -> ChallengeRecord | None: ...

    def mark_challenge_used(self, challenge_id: str, order_id: str, used_at: datetime) -> bool:
        """Đặt used_at chỉ khi đang null, trong một thao tác nguyên tử.

        Trả True nếu chính lời gọi này đã đánh dấu; False nếu đã có request khác dùng trước.
        """

    def set_order_status(self, order_id: str, status: str) -> None: ...

    # Ảnh khiếu nại (bucket riêng tư claim-images) và ảnh demo
    def save_claim_images(self, claim_id: str, images: list[bytes]) -> list[str]:
        """Lưu 3 ảnh, trả đường dẫn trong bucket theo thứ tự."""

    def signed_urls(self, paths: list[str], expires_seconds: int = 600) -> dict[str, str]:
        """URL ký hạn ngắn cho ảnh riêng tư; đường dẫn không ký được thì vắng trong kết quả."""

    def download_images(self, bucket: str, paths: list[str]) -> list[bytes]: ...

    def public_url(self, bucket: str, path: str) -> str: ...

    # Khiếu nại
    def insert_claim(self, claim: ClaimRecord) -> None: ...

    def get_claim(self, claim_id: str) -> ClaimRecord | None: ...

    def list_claims(self, query: ClaimQuery) -> tuple[list[ClaimRecord], int]:
        """Điểm tăng dần (rủi ro cao trước, chưa có điểm xếp cuối), rồi mới nhất trước."""

    def decide_claim(
        self, claim_id: str, decision: str, note: str | None, decided_by: str, decided_at: datetime
    ) -> bool:
        """Chỉ cập nhật khi khiếu nại đang pending_review (nguyên tử). Trả True nếu đã cập nhật."""

    def recent_image_hashes(self, limit: int = 1000) -> list[int]:
        """dHash ảnh [1], [2] của các khiếu nại gần nhất KHÔNG bị kết luận SUSPECTED_FAKE.

        Bỏ khiếu nại nghi giả vì ảnh của chúng thường là bản sửa từ một ảnh thật; nếu giữ lại, chính
        ảnh thật gửi sau sẽ "gần trùng ảnh đã sửa" và bị bắt nhầm.
        """

    def count_claims_since(self, since: datetime) -> int:
        """Số lần thẩm định từ mốc này (mọi nguồn), để giữ trần lượt gọi mô hình mỗi ngày."""

    # Ca demo
    def list_demo_cases(self) -> list[DemoCaseRecord]: ...

    def get_demo_case(self, case_id: str) -> DemoCaseRecord | None: ...
