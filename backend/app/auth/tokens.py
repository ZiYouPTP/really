"""Token Bearer: JWT HS256 ký bằng TOKEN_SECRET, hạn 12 giờ."""

from datetime import UTC, datetime, timedelta

import jwt

from app.auth.users import USERS_BY_ID, DemoUser
from app.config import Settings
from app.errors import ApiError

ALGORITHM = "HS256"
ISSUER = "that-khong-backend"


def _secret(settings: Settings) -> str:
    # HS256 cần khóa đủ dài; khóa ngắn hoặc thiếu là lỗi cấu hình, không được âm thầm chạy tiếp.
    if len(settings.token_secret) < 32:
        raise ApiError("internal_error", 500, "Máy chủ chưa cấu hình đăng nhập. Thử lại sau")
    return settings.token_secret


def issue_token(user: DemoUser, settings: Settings, now: datetime | None = None) -> tuple[str, datetime]:
    now = now or datetime.now(UTC)
    expires_at = now + timedelta(hours=settings.token_ttl_hours)
    payload = {"sub": user.id, "role": user.role, "iat": now, "exp": expires_at, "iss": ISSUER}
    return jwt.encode(payload, _secret(settings), algorithm=ALGORITHM), expires_at


def verify_token(token: str, settings: Settings) -> DemoUser:
    try:
        payload = jwt.decode(
            token,
            _secret(settings),
            algorithms=[ALGORITHM],
            issuer=ISSUER,
            options={"require": ["sub", "exp", "iss"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise _unauthorized("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại") from exc
    except jwt.InvalidTokenError as exc:
        raise _unauthorized("Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại") from exc

    user = USERS_BY_ID.get(payload["sub"])
    if user is None or payload.get("role") != user.role:
        raise _unauthorized("Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại")
    return user


def _unauthorized(message: str) -> ApiError:
    return ApiError("unauthorized", 401, message, headers={"WWW-Authenticate": "Bearer"})
