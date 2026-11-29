"""Dependency FastAPI: lấy người dùng từ header Authorization và kiểm tra vai."""

from typing import Annotated

from fastapi import Depends, Header

from app.auth.tokens import verify_token
from app.auth.users import DemoUser, Role
from app.config import Settings, get_settings
from app.errors import ApiError


def current_user(
    settings: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str | None, Header()] = None,
) -> DemoUser:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise ApiError(
            "unauthorized", 401, "Cần đăng nhập để dùng chức năng này", headers={"WWW-Authenticate": "Bearer"}
        )
    return verify_token(token.strip(), settings)


CurrentUser = Annotated[DemoUser, Depends(current_user)]


def require_roles(*roles: Role):
    def checker(user: CurrentUser) -> DemoUser:
        if user.role not in roles:
            raise ApiError("forbidden", 403, "Tài khoản của bạn không có quyền dùng chức năng này")
        return user

    return checker
