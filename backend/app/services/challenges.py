"""Thử thách chụp ảnh: hạn 120 giây (+15 giây trễ tải ảnh), dùng một lần, lưu trong DB.

Lambda có thể chạy nhiều bản cùng lúc, nên trạng thái nằm ở bảng `challenges` (qua Store),
không nằm trong bộ nhớ tiến trình.
"""

import secrets
from datetime import UTC, datetime, timedelta

from app.config import Settings
from app.errors import ApiError
from app.storage.base import ChallengeRecord, Store

# Cử chỉ được cấp trong thử thách: mỗi cử chỉ dễ nhận ra bằng một bàn tay. "Làm dấu OK" không còn được
# cấp vì Nova nhận sai nhiều (thành xòe tay hoặc chữ V); mô hình vẫn nhận diện được nó (prompts.GESTURE_KEYS)
# để chấm ảnh chụp sẵn trong bộ đánh giá và ca demo cũ.
GESTURES = (
    "Giơ ngón cái",
    "Nắm tay",
    "Giơ 2 ngón tay chữ V",
    "Xòe bàn tay",
)

ANGLES = (
    "Chụp từ trên xuống",
    "Chụp nghiêng",
)


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def can_refund(status: str, return_deadline: datetime | None, now: datetime) -> bool:
    """Theo v1.2: đơn đã giao và chưa quá hạn đổi trả."""
    return status == "delivered" and (return_deadline is None or now <= return_deadline)


def create_challenge(
    order_id: str,
    store: Store,
    settings: Settings,
    now: datetime | None = None,
    buyer_id: str | None = None,
) -> ChallengeRecord:
    """buyer_id: người mua đang đăng nhập; đơn phải thuộc người này (v1.2)."""
    now = now or datetime.now(UTC)
    order = store.get_order(order_id)
    if order is None:
        raise ApiError("not_found", 404, "Không tìm thấy đơn hàng này", {"resource": "order"})
    if buyer_id is not None and order.buyer_id != buyer_id:
        raise ApiError("forbidden", 403, "Đơn hàng này không thuộc tài khoản của bạn")
    if not can_refund(order.status, order.return_deadline, now):
        raise ApiError(
            "invalid_state_transition",
            409,
            "Đơn hàng này không còn trong thời gian khiếu nại",
            {"order_status": order.status},
        )

    store.delete_unused_challenges(order_id)
    challenge = ChallengeRecord(
        challenge_id=f"ch_{secrets.token_hex(6)}",
        order_id=order_id,
        code=f"{secrets.randbelow(900) + 100}",
        gesture=secrets.choice(GESTURES),
        angle=secrets.choice(ANGLES),
        issued_at=now,
        expires_at=now + timedelta(seconds=settings.challenge_ttl_seconds),
        user_id=buyer_id,
    )
    store.insert_challenge(challenge)
    return challenge


def consume_challenge(
    challenge_id: str,
    order_id: str,
    store: Store,
    settings: Settings,
    now: datetime | None = None,
    buyer_id: str | None = None,
) -> ChallengeRecord:
    """Kiểm tra thử thách còn dùng được rồi đánh dấu đã dùng (nguyên tử)."""
    now = now or datetime.now(UTC)
    challenge = store.get_challenge(challenge_id)
    if challenge is None:
        raise ApiError(
            "not_found", 404, "Không tìm thấy thử thách. Hãy nhận thử thách mới", {"resource": "challenge"}
        )
    if buyer_id is not None and challenge.user_id not in (None, buyer_id):
        raise ApiError("forbidden", 403, "Thử thách này không thuộc tài khoản của bạn")
    if challenge.order_id != order_id:
        raise ApiError("invalid_request", 400, "Thử thách không thuộc đơn hàng này", {"field": "order_id"})
    if challenge.used_at is not None:
        raise ApiError("challenge_replayed", 409, "Thử thách đã được dùng. Hãy nhận thử thách mới")
    if now > challenge.expires_at + timedelta(seconds=settings.upload_grace_seconds):
        raise ApiError("challenge_expired", 410, "Thử thách đã hết hạn. Hãy nhận thử thách mới")

    # Hai request cùng lúc đều có thể qua các bước kiểm tra trên; chỉ một request đánh dấu được.
    if not store.mark_challenge_used(challenge_id, order_id, now):
        raise ApiError("challenge_replayed", 409, "Thử thách đã được dùng. Hãy nhận thử thách mới")
    challenge.used_at = now
    return challenge
