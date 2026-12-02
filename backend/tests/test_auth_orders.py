"""Test đăng nhập, token, quyền theo vai và GET /orders (thỏa thuận v1.2, mục 6 bản bổ sung)."""

from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.auth.tokens import issue_token
from app.auth.users import USERS_BY_ID
from app.config import get_settings
from app.main import app
from app.storage import MemoryStore
from tests.conftest import PASSWORDS, TEST_SETTINGS, auth

API = "/api/v1"
EMAILS = {"buyer": "buyer@really.vn", "seller": "seller@really.vn", "admin": "admin@really.vn"}


def login(client: TestClient, email: str, password: str):
    return client.post(f"{API}/auth/login", json={"email": email, "password": password})


@pytest.fixture
def other_orders(store: MemoryStore) -> MemoryStore:
    """Thêm một đơn của người mua khác, shop khác để kiểm tra phạm vi theo vai."""
    base = store.orders["DH-240117"]
    store.orders["DH-999001"] = replace(
        base,
        id="DH-999001",
        buyer_id="usr_buyer_2",
        seller_id="usr_seller_2",
        shop="Shop Khác",
        product="Bình hoa thủy tinh",
    )
    return store


# Đăng nhập


@pytest.mark.parametrize("role", ["buyer", "seller", "admin"])
def test_login_returns_token_and_user(anon_client: TestClient, role: str) -> None:
    res = login(anon_client, EMAILS[role], PASSWORDS[role])
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == role
    assert body["user"]["email"] == EMAILS[role]
    expires = datetime.fromisoformat(body["expires_at"].replace("Z", "+00:00"))
    assert 11.9 <= (expires - datetime.now(UTC)).total_seconds() / 3600 <= 12.01

    me = anon_client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200
    assert me.json() == body["user"]


def test_seller_has_shop_name(anon_client: TestClient) -> None:
    body = login(anon_client, EMAILS["seller"], PASSWORDS["seller"]).json()
    assert body["user"]["shop_name"] == "NVDIA SHOP"


def test_login_email_is_case_insensitive(anon_client: TestClient) -> None:
    assert login(anon_client, "  Buyer@Really.VN ", PASSWORDS["buyer"]).status_code == 200


@pytest.mark.parametrize(
    ("email", "password"),
    [
        ("buyer@really.vn", "sai-mat-khau"),
        ("nobody@really.vn", "buyer-pass"),
        ("buyer@really.vn", "seller-pass"),
    ],
)
def test_login_wrong_credentials(anon_client: TestClient, email: str, password: str) -> None:
    res = login(anon_client, email, password)
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "invalid_credentials"


def test_login_refused_when_password_not_configured(anon_client: TestClient) -> None:
    no_admin = TEST_SETTINGS.model_copy(update={"demo_admin_password": ""})
    app.dependency_overrides[get_settings] = lambda: no_admin
    res = login(anon_client, EMAILS["admin"], "")
    assert res.status_code in (400, 401)
    assert login(anon_client, EMAILS["admin"], "x").status_code == 401


def test_login_without_token_secret_is_internal_error(anon_client: TestClient) -> None:
    short_secret = TEST_SETTINGS.model_copy(update={"token_secret": "short"})
    app.dependency_overrides[get_settings] = lambda: short_secret
    res = login(anon_client, EMAILS["buyer"], PASSWORDS["buyer"])
    assert res.status_code == 500
    assert res.json()["error"]["code"] == "internal_error"


def test_login_rate_limited(anon_client: TestClient) -> None:
    for _ in range(10):
        assert login(anon_client, EMAILS["buyer"], "sai").status_code == 401
    res = login(anon_client, EMAILS["buyer"], PASSWORDS["buyer"])
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "rate_limited"
    assert int(res.headers["Retry-After"]) > 0


def test_rate_limit_ignores_spoofed_forwarded_for(anon_client: TestClient) -> None:
    # Kẻ tấn công đổi phần đầu X-Forwarded-For mỗi lần; phần cuối do proxy thêm vào thì không đổi.
    for i in range(10):
        anon_client.headers["X-Forwarded-For"] = f"10.0.0.{i}, 1.2.3.4"
        assert login(anon_client, EMAILS["buyer"], "sai").status_code == 401
    anon_client.headers["X-Forwarded-For"] = "10.9.9.9, 1.2.3.4"
    assert login(anon_client, EMAILS["buyer"], "sai").status_code == 429


# Token


@pytest.mark.parametrize(
    "header",
    [None, "Bearer", "Basic abc", "Bearer not-a-jwt"],
)
def test_me_rejects_missing_or_bad_token(anon_client: TestClient, header: str | None) -> None:
    headers = {"Authorization": header} if header else {}
    res = anon_client.get(f"{API}/auth/me", headers=headers)
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"
    assert res.headers["WWW-Authenticate"] == "Bearer"


def test_expired_token(anon_client: TestClient) -> None:
    token, _ = issue_token(USERS_BY_ID["usr_buyer_1"], TEST_SETTINGS, datetime.now(UTC) - timedelta(hours=13))
    res = anon_client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401
    assert "hết hạn" in res.json()["error"]["message"]


def test_token_signed_with_other_secret(anon_client: TestClient) -> None:
    other = TEST_SETTINGS.model_copy(update={"token_secret": "another-secret-" + "y" * 40})
    token, _ = issue_token(USERS_BY_ID["usr_admin_1"], other)
    res = anon_client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


# Quyền theo vai cho thử thách


def test_challenge_requires_login(anon_client: TestClient) -> None:
    res = anon_client.post(f"{API}/challenge", json={"order_id": "DH-240117"})
    assert res.status_code == 401


@pytest.mark.parametrize("role", ["seller", "admin"])
def test_only_buyer_can_create_challenge(anon_client: TestClient, role: str) -> None:
    res = anon_client.post(f"{API}/challenge", json={"order_id": "DH-240117"}, headers=auth(role))
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_buyer_cannot_challenge_other_buyers_order(client: TestClient, other_orders: MemoryStore) -> None:
    res = client.post(f"{API}/challenge", json={"order_id": "DH-999001"})
    assert res.status_code == 403


def test_verify_claim_requires_buyer(anon_client: TestClient) -> None:
    res = anon_client.post(
        f"{API}/verify-claim", data={"challenge_id": "chl_x", "order_id": "DH-240117"}, headers=auth("seller")
    )
    assert res.status_code == 403


# Danh sách đơn


def ids(res) -> list[str]:
    assert res.status_code == 200, res.text
    return [order["id"] for order in res.json()["items"]]


def test_orders_require_login(anon_client: TestClient) -> None:
    assert anon_client.get(f"{API}/orders").status_code == 401


def test_buyer_sees_only_own_orders(client: TestClient, other_orders: MemoryStore) -> None:
    res = client.get(f"{API}/orders")
    found = ids(res)
    assert "DH-999001" not in found
    assert len(found) == 15
    assert res.json()["total"] == 15


def test_buyer_cannot_widen_scope_with_filters(client: TestClient, other_orders: MemoryStore) -> None:
    assert "DH-999001" not in ids(client.get(f"{API}/orders", params={"buyer_id": "usr_buyer_2"}))


def test_seller_sees_own_shop(anon_client: TestClient, other_orders: MemoryStore) -> None:
    found = ids(anon_client.get(f"{API}/orders", headers=auth("seller")))
    assert "DH-999001" not in found
    assert len(found) == 15


def test_admin_sees_all_and_filters(anon_client: TestClient, other_orders: MemoryStore) -> None:
    headers = auth("admin")
    assert len(ids(anon_client.get(f"{API}/orders", headers=headers))) == 16
    assert ids(anon_client.get(f"{API}/orders", headers=headers, params={"buyer_id": "usr_buyer_2"})) == [
        "DH-999001"
    ]
    assert ids(anon_client.get(f"{API}/orders", headers=headers, params={"seller_id": "usr_seller_2"})) == [
        "DH-999001"
    ]
    own_shop = anon_client.get(f"{API}/orders", headers=headers, params={"seller_id": "usr_seller_1"})
    assert len(ids(own_shop)) == 15


@pytest.mark.parametrize(
    ("q", "expected"),
    [
        ("dh-240117", ["DH-240117"]),
        ("bát sứ", ["DH-240117"]),
        ("TIPO", ["DH-240088"]),
        ("dry gân", ["DH-240093", "DH-240094"]),
        ("váy dạ hội", ["DH-240127", "DH-240126", "DH-240125"]),
        ("quần short", ["DH-240124"]),
        ("không có đơn nào", []),
    ],
)
def test_orders_search(client: TestClient, q: str, expected: list[str]) -> None:
    assert ids(client.get(f"{API}/orders", params={"q": q})) == expected


def test_orders_status_filter(client: TestClient, store: MemoryStore) -> None:
    store.orders["DH-240081"].status = "return_review"
    assert ids(client.get(f"{API}/orders", params={"status": "return_review"})) == ["DH-240081"]
    assert len(ids(client.get(f"{API}/orders", params={"status": "delivered"}))) == 14


def test_orders_sorted_newest_first_and_paginated(client: TestClient) -> None:
    first = client.get(f"{API}/orders", params={"page_size": 4}).json()
    last = client.get(f"{API}/orders", params={"page_size": 4, "page": 4}).json()
    assert [o["id"] for o in first["items"]] == ["DH-FREE", "DH-240127", "DH-240126", "DH-240081"]
    assert first["has_more"] is True and first["total"] == 15
    assert [o["id"] for o in last["items"]] == ["DH-240122", "DH-240121", "DH-240094"]
    assert last["has_more"] is False


@pytest.mark.parametrize("params", [{"page": 0}, {"page_size": 51}, {"status": "lost"}, {"q": "x" * 61}])
def test_orders_bad_query(client: TestClient, params: dict) -> None:
    res = client.get(f"{API}/orders", params=params)
    assert res.status_code in (400, 422)
    assert res.json()["error"]["code"] in ("invalid_request", "validation_error")


def test_order_shape(client: TestClient) -> None:
    order = client.get(f"{API}/orders/DH-240117").json()
    assert order["can_refund"] is True
    assert order["total_price"] == order["price"] + order["shipping_fee"]
    assert order["seller_id"] == "usr_seller_1"
    assert order["return_issues"]
    assert order["ordered_at"].endswith("Z")


# Chi tiết đơn


def test_get_order_not_found(client: TestClient) -> None:
    res = client.get(f"{API}/orders/DH-000000")
    assert res.status_code == 404
    assert res.json()["error"]["details"] == {"resource": "order"}


@pytest.mark.parametrize(("role", "status"), [("buyer", 403), ("seller", 403), ("admin", 200)])
def test_get_other_order_by_role(
    anon_client: TestClient, other_orders: MemoryStore, role: str, status: int
) -> None:
    res = anon_client.get(f"{API}/orders/DH-999001", headers=auth(role))
    assert res.status_code == status
