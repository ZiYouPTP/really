"""Fixture dùng chung: cấu hình test, MemoryStore, client đã đăng nhập. Không gọi Supabase thật."""

import pytest
from fastapi.testclient import TestClient

from app.auth.tokens import issue_token
from app.auth.users import DEMO_USERS
from app.config import Settings, get_settings
from app.main import app
from app.rate_limit import login_limiter
from app.storage import MemoryStore, get_store

TEST_SETTINGS = Settings(
    token_secret="test-secret-" + "x" * 40,
    demo_buyer_password="buyer-pass",
    demo_seller_password="seller-pass",
    demo_admin_password="admin-pass",
    cors_origins="http://localhost:3000",
    cors_origin_regex=None,
)

PASSWORDS = {"buyer": "buyer-pass", "seller": "seller-pass", "admin": "admin-pass"}


def token_for(role: str, settings: Settings = TEST_SETTINGS) -> str:
    user = next(user for user in DEMO_USERS if user.role == role)
    return issue_token(user, settings)[0]


def auth(role: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token_for(role)}"}


@pytest.fixture
def settings() -> Settings:
    return TEST_SETTINGS


@pytest.fixture
def store() -> MemoryStore:
    return MemoryStore.with_demo_orders()


@pytest.fixture
def anon_client(store: MemoryStore):
    """Client chưa đăng nhập; Store và Settings được thay bằng bản test."""
    login_limiter.reset()
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    yield TestClient(app)
    app.dependency_overrides.clear()
    login_limiter.reset()


@pytest.fixture
def client(anon_client: TestClient) -> TestClient:
    """Client đã đăng nhập bằng tài khoản người mua demo."""
    anon_client.headers.update(auth("buyer"))
    return anon_client
