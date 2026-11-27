from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass
class OrderRecord:
    id: str
    status: str
    return_deadline: datetime | None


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

    def delete_unused_challenges(self, order_id: str) -> None:
        """Vô hiệu thử thách cũ chưa dùng của cùng đơn."""

    def insert_challenge(self, challenge: ChallengeRecord) -> None: ...

    def get_challenge(self, challenge_id: str) -> ChallengeRecord | None: ...

    def mark_challenge_used(self, challenge_id: str, order_id: str, used_at: datetime) -> bool:
        """Đặt used_at chỉ khi đang null, trong một thao tác nguyên tử.

        Trả True nếu chính lời gọi này đã đánh dấu; False nếu đã có request khác dùng trước.
        """
