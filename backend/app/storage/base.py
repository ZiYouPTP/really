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
