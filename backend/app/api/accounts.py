"""Đăng nhập và đơn hàng theo docs/api-contract.md (v1.2)."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.auth.deps import CurrentUser
from app.auth.tokens import issue_token
from app.auth.users import DemoUser, authenticate
from app.config import Settings, get_settings
from app.errors import ApiError
from app.rate_limit import client_ip, login_limiter
from app.schemas import LoginRequest, LoginResponse, Order, OrderPage, OrderStatus, User
from app.services.challenges import iso
from app.services.orders import MAX_PAGE_SIZE, get_order_for, list_orders_for
from app.storage import Store, get_store

router = APIRouter()

SettingsDep = Annotated[Settings, Depends(get_settings)]
StoreDep = Annotated[Store, Depends(get_store)]


def to_user(user: DemoUser) -> User:
    return User(id=user.id, email=user.email, name=user.name, role=user.role, shop_name=user.shop_name)


@router.post("/auth/login", response_model=LoginResponse)
def login(body: LoginRequest, request: Request, settings: SettingsDep) -> LoginResponse:
    login_limiter.check(client_ip(request))
    user = authenticate(body.email, body.password, settings)
    if user is None:
        raise ApiError("invalid_credentials", 401, "Email hoặc mật khẩu không đúng")
    token, expires_at = issue_token(user, settings, datetime.now(UTC))
    return LoginResponse(user=to_user(user), access_token=token, expires_at=iso(expires_at))


@router.get("/auth/me", response_model=User)
def me(user: CurrentUser) -> User:
    return to_user(user)


@router.get("/orders", response_model=OrderPage)
def list_orders(
    user: CurrentUser,
    store: StoreDep,
    status: OrderStatus | None = None,
    q: Annotated[str | None, Query(max_length=60)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = 20,
    buyer_id: Annotated[str | None, Query(max_length=40)] = None,
    seller_id: Annotated[str | None, Query(max_length=40)] = None,
) -> OrderPage:
    return list_orders_for(
        user,
        store,
        status=status,
        q=q,
        page=page,
        page_size=page_size,
        buyer_id=buyer_id,
        seller_id=seller_id,
    )


@router.get("/orders/{order_id}", response_model=Order)
def get_order(order_id: str, user: CurrentUser, store: StoreDep) -> Order:
    return get_order_for(user, order_id, store)
