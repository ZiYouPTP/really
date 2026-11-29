"""3 tài khoản demo. Mật khẩu không nằm trong mã: lấy từ biến môi trường DEMO_*_PASSWORD."""

import hmac
from dataclasses import dataclass
from typing import Literal

from app.config import Settings

Role = Literal["buyer", "seller", "admin"]


@dataclass(frozen=True)
class DemoUser:
    id: str
    email: str
    name: str
    role: Role
    shop_name: str | None = None


DEMO_USERS: tuple[DemoUser, ...] = (
    DemoUser(id="usr_buyer_1", email="buyer@really.vn", name="Người mua demo", role="buyer"),
    DemoUser(
        id="usr_seller_1",
        email="seller@really.vn",
        name="Người bán demo",
        role="seller",
        shop_name="Gốm Lam Thủy",
    ),
    DemoUser(id="usr_admin_1", email="admin@really.vn", name="Admin demo", role="admin"),
)

USERS_BY_ID = {user.id: user for user in DEMO_USERS}
USERS_BY_EMAIL = {user.email: user for user in DEMO_USERS}


def password_for(user: DemoUser, settings: Settings) -> str:
    return {
        "buyer": settings.demo_buyer_password,
        "seller": settings.demo_seller_password,
        "admin": settings.demo_admin_password,
    }[user.role]


def authenticate(email: str, password: str, settings: Settings) -> DemoUser | None:
    user = USERS_BY_EMAIL.get(email.strip().lower())
    # Vẫn so sánh khi email sai để thời gian phản hồi không lộ email nào tồn tại.
    expected = password_for(user, settings) if user else ""
    matched = hmac.compare_digest(password.encode(), expected.encode())
    # Mật khẩu chưa cấu hình (rỗng) thì tài khoản đó không đăng nhập được.
    if user is None or not expected or not matched:
        return None
    return user
