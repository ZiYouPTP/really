"""Dependency FastAPI: lấy người dùng từ header Authorization và kiểm tra vai."""

from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth.tokens import verify_token
from app.auth.users import DemoUser, Role
from app.config import Settings, get_settings
from app.errors import ApiError

# auto_error=False để tự trả lỗi theo định dạng v1.2; HTTPBearer giúp /docs có nút Authorize.
bearer = HTTPBearer(auto_error=False, description="Dán access_token lấy từ POST /auth/login")


def current_user(
    settings: Annotated[Settings, Depends(get_settings)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> DemoUser:
    token = credentials.credentials if credentials else ""
    if not token.strip():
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
