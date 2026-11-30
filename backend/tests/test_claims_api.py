"""BE-07: GET /claims, GET /claims/{id}, POST /claims/{id}/decision theo vai."""

from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.storage import MemoryStore
from app.storage.base import ClaimRecord, SignalRecord
from tests.conftest import auth

API = "/api/v1"
SIGNALS = [
    SignalRecord("challenge", "Đúng thử thách", 40, 90, "pass", "Thấy mã"),
    SignalRecord("product_match", "Khớp sản phẩm gốc", 25, 80, "pass", "Khớp"),
    SignalRecord("angle_consistency", "Nhất quán giữa các góc", 15, 80, "pass", "Khớp"),
    SignalRecord("damage_plausibility", "Vết hỏng hợp lý", 10, 80, "pass", "Hợp lý"),
    SignalRecord("forensics", "Pháp y ảnh", 10, 100, "pass", "Không có dấu hiệu"),
]


def add_claim(store: MemoryStore, claim_id: str, order_id: str = "DH-240117", **overrides) -> ClaimRecord:
    record = ClaimRecord(
        claim_id=claim_id,
        order_id=order_id,
        buyer_id="usr_buyer_1",
        buyer_name="Người mua demo",
        description="",
        status="pending_review",
        source="live",
        submitted_at=datetime.now(UTC),
        verdict="TRUSTED",
        score=86,
        summary="Ảnh đáp ứng đúng thử thách",
        explanation="",
        recommended_action="REFUND",
        suggested_reply="",
        evidence=[{"image_index": i, "path": None, "captured_at": None} for i in range(3)],
        signals=list(SIGNALS),
    )
    record = replace(record, **overrides)
    store.insert_claim(record)
    if record.source == "live" and record.status == "pending_review":
        store.orders[order_id].status = "return_review"
    return record


@pytest.fixture
def other_shop(store: MemoryStore) -> MemoryStore:
    store.orders["DH-999001"] = replace(
        store.orders["DH-240117"], id="DH-999001", buyer_id="usr_buyer_2", seller_id="usr_seller_2"
    )
    return store


def ids(res) -> list[str]:
    assert res.status_code == 200, res.text
    return [claim["claim_id"] for claim in res.json()["items"]]


def test_claims_require_login(anon_client: TestClient) -> None:
    assert anon_client.get(f"{API}/claims").status_code == 401


def test_claims_scoped_by_role(anon_client: TestClient, store: MemoryStore, other_shop: MemoryStore) -> None:
    add_claim(store, "clm_mine")
    add_claim(store, "clm_other", "DH-999001", buyer_id="usr_buyer_2")
    assert ids(anon_client.get(f"{API}/claims", headers=auth("buyer"))) == ["clm_mine"]
    assert ids(anon_client.get(f"{API}/claims", headers=auth("seller"))) == ["clm_mine"]
    assert sorted(ids(anon_client.get(f"{API}/claims", headers=auth("admin")))) == ["clm_mine", "clm_other"]


def test_claims_sorted_risky_first_then_newest(client: TestClient, store: MemoryStore) -> None:
    now = datetime.now(UTC)
    add_claim(store, "clm_safe", score=90, submitted_at=now)
    add_claim(store, "clm_risky", "DH-240093", score=20, verdict="SUSPECTED_FAKE", submitted_at=now)
    add_claim(
        store, "clm_old", "DH-240112", score=20, verdict="SUSPECTED_FAKE", submitted_at=now - timedelta(1)
    )
    add_claim(store, "clm_failed", "DH-240088", status="failed", verdict=None, score=None, signals=[])
    assert ids(client.get(f"{API}/claims")) == ["clm_risky", "clm_old", "clm_safe", "clm_failed"]
    page = client.get(f"{API}/claims", params={"page_size": 2}).json()
    assert page["total"] == 4 and page["has_more"] is True


def test_claims_filters(client: TestClient, store: MemoryStore) -> None:
    add_claim(store, "clm_a")
    add_claim(store, "clm_b", "DH-240093", source="demo")
    assert ids(client.get(f"{API}/claims", params={"source": "demo"})) == ["clm_b"]
    assert ids(client.get(f"{API}/claims", params={"order_id": "DH-240117"})) == ["clm_a"]
    assert client.get(f"{API}/claims", params={"status": "lost"}).status_code == 400


def test_get_claim_by_role(anon_client: TestClient, store: MemoryStore, other_shop: MemoryStore) -> None:
    add_claim(store, "clm_other", "DH-999001", buyer_id="usr_buyer_2")
    assert anon_client.get(f"{API}/claims/clm_other", headers=auth("buyer")).status_code == 403
    assert anon_client.get(f"{API}/claims/clm_other", headers=auth("seller")).status_code == 403
    res = anon_client.get(f"{API}/claims/clm_other", headers=auth("admin"))
    assert res.status_code == 200
    assert [s["id"] for s in res.json()["signals"]][0] == "challenge"
    missing = anon_client.get(f"{API}/claims/clm_none", headers=auth("admin"))
    assert missing.status_code == 404
    assert missing.json()["error"]["details"] == {"resource": "claim"}


@pytest.mark.parametrize(
    ("decision", "order_status"),
    [("approved", "refunded"), ("rejected", "delivered"), ("retake_requested", "delivered")],
)
def test_seller_decision_updates_claim_and_order(
    anon_client: TestClient, store: MemoryStore, decision: str, order_status: str
) -> None:
    add_claim(store, "clm_x")
    res = anon_client.post(
        f"{API}/claims/clm_x/decision",
        json={"decision": decision, "note": " Ảnh rõ "},
        headers=auth("seller"),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["claim"]["status"] == decision
    assert body["claim"]["seller_decision"] == decision
    assert body["claim"]["seller_note"] == "Ảnh rõ"
    assert body["claim"]["decided_by"] == "usr_seller_1"
    assert body["order"]["status"] == order_status
    assert store.orders["DH-240117"].status == order_status


def test_retake_lets_buyer_get_new_challenge(anon_client: TestClient, store: MemoryStore) -> None:
    add_claim(store, "clm_x")
    anon_client.post(
        f"{API}/claims/clm_x/decision", json={"decision": "retake_requested"}, headers=auth("admin")
    )
    res = anon_client.post(f"{API}/challenge", json={"order_id": "DH-240117"}, headers=auth("buyer"))
    assert res.status_code == 201


def test_decision_only_once(anon_client: TestClient, store: MemoryStore) -> None:
    add_claim(store, "clm_x")
    first = anon_client.post(
        f"{API}/claims/clm_x/decision", json={"decision": "approved"}, headers=auth("seller")
    )
    assert first.status_code == 200
    again = anon_client.post(
        f"{API}/claims/clm_x/decision", json={"decision": "rejected"}, headers=auth("seller")
    )
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "invalid_state_transition"


def test_failed_claim_cannot_be_decided(anon_client: TestClient, store: MemoryStore) -> None:
    add_claim(store, "clm_f", status="failed", verdict=None, score=None, signals=[])
    res = anon_client.post(
        f"{API}/claims/clm_f/decision", json={"decision": "approved"}, headers=auth("seller")
    )
    assert res.status_code == 409


def test_buyer_and_other_seller_cannot_decide(
    anon_client: TestClient, store: MemoryStore, other_shop: MemoryStore
) -> None:
    add_claim(store, "clm_x")
    add_claim(store, "clm_other", "DH-999001", buyer_id="usr_buyer_2")
    assert (
        anon_client.post(
            f"{API}/claims/clm_x/decision", json={"decision": "approved"}, headers=auth("buyer")
        ).status_code
        == 403
    )
    assert (
        anon_client.post(
            f"{API}/claims/clm_other/decision", json={"decision": "approved"}, headers=auth("seller")
        ).status_code
        == 403
    )


def test_demo_claim_decision_keeps_order(anon_client: TestClient, store: MemoryStore) -> None:
    add_claim(store, "clm_demo", source="demo")
    res = anon_client.post(
        f"{API}/claims/clm_demo/decision", json={"decision": "approved"}, headers=auth("admin")
    )
    assert res.status_code == 200
    assert store.orders["DH-240117"].status == "delivered"


@pytest.mark.parametrize("body", [{"decision": "maybe"}, {"decision": "approved", "note": "x" * 301}, {}])
def test_bad_decision_body(anon_client: TestClient, store: MemoryStore, body: dict) -> None:
    add_claim(store, "clm_x")
    res = anon_client.post(f"{API}/claims/clm_x/decision", json=body, headers=auth("seller"))
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "invalid_request"
