"""Lưu ảnh, lưu khiếu nại, đổi trạng thái đơn, khiếu nại failed, trần lượt mỗi ngày."""

from datetime import UTC, datetime

from fastapi.testclient import TestClient

from app.errors import ApiError
from app.rate_limit import verify_limiter
from app.services.claims import day_start, to_claim
from app.storage import MemoryStore
from tests.conftest import CLAIM_IMAGES, TEST_SETTINGS

API = "/api/v1"
FILES = [("images", (f"{i}.jpg", data, "image/jpeg")) for i, data in enumerate(CLAIM_IMAGES)]


def submit(client: TestClient, order_id: str = "DH-240117"):
    challenge = client.post(f"{API}/challenge", json={"order_id": order_id}).json()
    now = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    return client.post(
        f"{API}/verify-claim",
        data={
            "challenge_id": challenge["challenge_id"],
            "order_id": order_id,
            "description": "Miệng bát bị mẻ",
            "captured_at": [now] * 3,
        },
        files=FILES,
    )


def test_claim_images_and_record_are_saved(client: TestClient, store: MemoryStore) -> None:
    res = submit(client)
    assert res.status_code == 200
    body = res.json()
    claim = store.claims[body["claim_id"]]
    assert claim.status == "pending_review"
    assert claim.source == "live"
    assert claim.buyer_id == "usr_buyer_1"
    assert claim.challenge_id is not None
    assert [s.signal_id for s in claim.signals] == [s["id"] for s in body["signals"]]
    assert [row["path"] for row in claim.evidence] == [f"{body['claim_id']}/{i}.jpg" for i in range(3)]
    assert store.files[("claim-images", f"{body['claim_id']}/1.jpg")] == CLAIM_IMAGES[1]
    assert [e["url"] for e in body["evidence"]] == [
        f"memory://claim-images/{body['claim_id']}/{i}.jpg" for i in range(3)
    ]
    assert store.orders["DH-240117"].status == "return_review"


def test_order_in_review_cannot_get_new_challenge(client: TestClient) -> None:
    assert submit(client).status_code == 200
    res = client.post(f"{API}/challenge", json={"order_id": "DH-240117"})
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "invalid_state_transition"


def test_model_failure_saves_failed_claim_and_keeps_order(
    client: TestClient, store: MemoryStore, nova
) -> None:
    def broken(*args, **kwargs):
        raise ApiError("verification_unavailable", 503, "Chưa thẩm định được ảnh lúc này")

    nova.ask_json = broken
    res = submit(client)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "verification_unavailable"
    [claim] = store.claims.values()
    assert claim.status == "failed"
    assert claim.verdict is None
    assert store.orders["DH-240117"].status == "delivered"
    # Người mua lấy được thử thách mới để gửi lại.
    assert client.post(f"{API}/challenge", json={"order_id": "DH-240117"}).status_code == 201

    shown = to_claim(store.get_claim(claim.claim_id))
    assert shown.status == "failed"
    assert shown.verdict == "NEED_MORE_EVIDENCE"
    assert len(shown.signals) == 5
    assert all(signal.status == "not_applicable" for signal in shown.signals)


def test_daily_cap(client: TestClient, store: MemoryStore) -> None:
    capped = TEST_SETTINGS.model_copy(update={"daily_verification_cap": 1})
    from app.config import get_settings
    from app.main import app

    app.dependency_overrides[get_settings] = lambda: capped
    assert submit(client, "DH-240117").status_code == 200
    res = submit(client, "DH-240093")
    assert res.status_code == 503
    assert "hết lượt" in res.json()["error"]["message"]


def test_verify_rate_limit(client: TestClient) -> None:
    verify_limiter.max_requests = 2
    assert submit(client, "DH-240117").status_code == 200
    assert submit(client, "DH-240093").status_code == 200
    res = submit(client, "DH-240112")
    assert res.status_code == 429
    assert int(res.headers["Retry-After"]) > 0


def test_day_start_uses_vietnam_time() -> None:
    # 18:30 UTC ngày 30/11 là 01:30 sáng 01/12 ở Việt Nam: ngày mới bắt đầu lúc 17:00 UTC ngày 30/11.
    assert day_start(datetime(2026, 11, 30, 18, 30, tzinfo=UTC)) == datetime(2026, 11, 30, 17, 0, tzinfo=UTC)


def test_wrong_item_issue_field(client: TestClient, nova) -> None:
    nova.evidence.update(damage_visible=False, damage_type="none", item_clearly_visible=95)
    nova.product = {"same_product": 90, "claimed_difference_shown": 90}
    challenge = client.post(f"{API}/challenge", json={"order_id": "DH-240093"}).json()
    now = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    res = client.post(
        f"{API}/verify-claim",
        data={
            "challenge_id": challenge["challenge_id"],
            "order_id": "DH-240093",
            "issue": "Sai màu",
            "description": "Đặt áo đen, nhận áo trắng",
            "captured_at": [now] * 3,
        },
        files=FILES,
    )
    body = res.json()
    assert body["claim_type"] == "wrong_item"
    assert body["description"] == "Sai màu — Đặt áo đen, nhận áo trắng"
    assert body["recommended_action"] == "HUMAN_REVIEW"
    assert body["signals"][1]["label"] == "Đúng sai khác đã khai"


def test_free_order_stays_open(client: TestClient, store: MemoryStore) -> None:
    assert submit(client, "DH-FREE").status_code == 200
    assert store.orders["DH-FREE"].status == "delivered"
    assert client.post(f"{API}/challenge", json={"order_id": "DH-FREE"}).status_code == 201
