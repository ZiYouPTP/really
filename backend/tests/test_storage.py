"""Test lưu trữ: dùng đồng thời, health khi DB lỗi, điều kiện khiếu nại. Không gọi Supabase thật."""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.errors import ApiError
from app.main import app
from app.services.challenges import consume_challenge, create_challenge
from app.storage import MemoryStore, get_store
from app.storage.base import StoreUnavailableError
from app.storage.supabase_store import SupabaseStore

API = "/api/v1"
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 1000
THREE_IMAGES = [("images", (f"{i}.jpg", JPEG, "image/jpeg")) for i in range(3)]


@pytest.fixture
def store() -> MemoryStore:
    return MemoryStore.with_demo_orders()


def test_concurrent_consume_only_one_wins(store: MemoryStore) -> None:
    settings = get_settings()
    challenge = create_challenge("DH-240117", store, settings)
    barrier = threading.Barrier(8)

    def attempt() -> str:
        barrier.wait()
        try:
            consume_challenge(challenge.challenge_id, "DH-240117", store, settings)
            return "ok"
        except ApiError as exc:
            return exc.code

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda _: attempt(), range(8)))

    assert results.count("ok") == 1
    assert results.count("challenge_replayed") == 7


def test_mark_used_is_atomic_even_after_checks_pass(store: MemoryStore) -> None:
    # Mô phỏng 2 request cùng qua bước kiểm tra: lần đánh dấu thứ hai phải thất bại.
    challenge = create_challenge("DH-240093", store, get_settings())
    now = datetime.now(UTC)
    assert store.mark_challenge_used(challenge.challenge_id, "DH-240093", now) is True
    assert store.mark_challenge_used(challenge.challenge_id, "DH-240093", now) is False


def test_concurrent_verify_requests_over_http(store: MemoryStore) -> None:
    app.dependency_overrides[get_store] = lambda: store
    try:
        client = TestClient(app)
        challenge = client.post(f"{API}/challenge", json={"order_id": "DH-240117"}).json()

        def submit() -> int:
            return client.post(
                f"{API}/verify-claim",
                data={"challenge_id": challenge["challenge_id"], "order_id": "DH-240117"},
                files=THREE_IMAGES,
            ).status_code

        with ThreadPoolExecutor(max_workers=5) as pool:
            codes = list(pool.map(lambda _: submit(), range(5)))
    finally:
        app.dependency_overrides.clear()

    assert codes.count(200) == 1
    assert codes.count(409) == 4


def test_health_reports_db_error(store: MemoryStore) -> None:
    store.healthy = False
    app.dependency_overrides[get_store] = lambda: store
    try:
        res = TestClient(app).get(f"{API}/health")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 503
    assert res.json() == {"status": "error", "version": get_settings().app_version, "db": "error"}


def test_health_ok_when_db_reachable(store: MemoryStore) -> None:
    app.dependency_overrides[get_store] = lambda: store
    try:
        res = TestClient(app).get(f"{API}/health")
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 200
    assert res.json()["db"] == "ok"


def test_supabase_store_without_config_is_unavailable() -> None:
    supabase = SupabaseStore("", "")
    with pytest.raises(StoreUnavailableError):
        supabase.ping()
    app.dependency_overrides[get_store] = lambda: supabase
    try:
        client = TestClient(app)
        assert client.get(f"{API}/health").status_code == 503
        res = client.post(f"{API}/challenge", json={"order_id": "DH-240117"})
    finally:
        app.dependency_overrides.clear()
    assert res.status_code == 500
    assert res.json()["error"]["code"] == "internal_error"


@pytest.mark.parametrize(
    ("status", "deadline_offset_days"),
    [("refunded", 7), ("return_review", 7), ("delivered", -1)],
)
def test_challenge_requires_refundable_order(
    store: MemoryStore, status: str, deadline_offset_days: int
) -> None:
    order = store.orders["DH-240117"]
    order.status = status
    order.return_deadline = datetime.now(UTC) + timedelta(days=deadline_offset_days)
    with pytest.raises(ApiError) as exc:
        create_challenge("DH-240117", store, get_settings())
    assert exc.value.code == "invalid_state_transition"
    assert exc.value.status == 409


@pytest.mark.parametrize(
    "raw",
    [
        "https://abcdefghijklmnop.supabase.co",
        "https://abcdefghijklmnop.supabase.co/",
        "https://abcdefghijklmnop.supabase.co/rest/v1/",
        " https://abcdefghijklmnop.supabase.co/rest/v1 ",
    ],
)
def test_supabase_url_is_normalized(raw: str) -> None:
    from app.config import Settings

    assert Settings(supabase_url=raw).supabase_url == "https://abcdefghijklmnop.supabase.co"
