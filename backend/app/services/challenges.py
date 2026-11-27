"""Thử thách chụp ảnh.

Bản BE-02 giữ thử thách trong bộ nhớ của một tiến trình. BE-04 chuyển sang bảng
`challenges` trên Supabase, vì Lambda có thể chạy nhiều bản cùng lúc.
"""

import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.config import Settings
from app.errors import ApiError
from app.orders import DEMO_ORDER_IDS

GESTURES = (
    "Giơ 2 ngón tay cạnh sản phẩm",
    "Chạm ngón trỏ vào chỗ hỏng",
    "Đặt bàn tay mở bên trái sản phẩm",
)

ANGLES = (
    "Chụp từ trên xuống",
    "Chụp nghiêng từ bên phải",
    "Chụp ngang tầm sản phẩm",
)


@dataclass
class StoredChallenge:
    challenge_id: str
    order_id: str
    code: str
    gesture: str
    angle: str
    issued_at: datetime
    expires_at: datetime
    used_at: datetime | None = None


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class ChallengeStore:
    def __init__(self) -> None:
        self._items: dict[str, StoredChallenge] = {}

    def create(self, order_id: str, settings: Settings, now: datetime | None = None) -> StoredChallenge:
        if order_id not in DEMO_ORDER_IDS:
            raise ApiError("not_found", 404, "Không tìm thấy đơn hàng này", {"resource": "order"})
        now = now or datetime.now(UTC)
        # Thử thách cũ chưa dùng của cùng đơn bị vô hiệu (v1.2).
        stale = [cid for cid, c in self._items.items() if c.order_id == order_id and c.used_at is None]
        for cid in stale:
            del self._items[cid]
        challenge = StoredChallenge(
            challenge_id=f"ch_{secrets.token_hex(6)}",
            order_id=order_id,
            code=f"{secrets.randbelow(900) + 100}",
            gesture=secrets.choice(GESTURES),
            angle=secrets.choice(ANGLES),
            issued_at=now,
            expires_at=now + timedelta(seconds=settings.challenge_ttl_seconds),
        )
        self._items[challenge.challenge_id] = challenge
        return challenge

    def consume(
        self, challenge_id: str, order_id: str, settings: Settings, now: datetime | None = None
    ) -> StoredChallenge:
        """Kiểm tra thử thách còn dùng được rồi đánh dấu đã dùng."""
        now = now or datetime.now(UTC)
        challenge = self._items.get(challenge_id)
        if challenge is None:
            raise ApiError(
                "not_found",
                404,
                "Không tìm thấy thử thách. Hãy nhận thử thách mới",
                {"resource": "challenge"},
            )
        if challenge.order_id != order_id:
            raise ApiError(
                "invalid_request", 400, "Thử thách không thuộc đơn hàng này", {"field": "order_id"}
            )
        if challenge.used_at is not None:
            raise ApiError("challenge_replayed", 409, "Thử thách đã được dùng. Hãy nhận thử thách mới")
        deadline = challenge.expires_at + timedelta(seconds=settings.upload_grace_seconds)
        if now > deadline:
            raise ApiError("challenge_expired", 410, "Thử thách đã hết hạn. Hãy nhận thử thách mới")
        challenge.used_at = now
        return challenge


challenge_store = ChallengeStore()
