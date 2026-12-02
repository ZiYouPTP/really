"""Test thử thách và thẩm định. Fixture `client` (đã đăng nhập người mua) nằm ở conftest.py."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.storage import MemoryStore
from tests.conftest import CLAIM_IMAGES, JPEG, PNG

API = "/api/v1"
THREE_IMAGES = [
    ("1.jpg", CLAIM_IMAGES[0], "image/jpeg"),
    ("2.png", PNG, "image/png"),
    ("3.jpg", CLAIM_IMAGES[2], "image/jpeg"),
]
SIGNAL_ORDER = ["challenge", "product_match", "angle_consistency", "damage_plausibility", "forensics"]


def new_challenge(client: TestClient, order_id: str = "DH-240117") -> dict:
    res = client.post(f"{API}/challenge", json={"order_id": order_id})
    assert res.status_code == 201
    return {**res.json(), "order_id": order_id}


def submit(client: TestClient, challenge: dict, images: list[tuple[str, bytes, str]] | None = None):
    images = THREE_IMAGES if images is None else images
    return client.post(
        f"{API}/verify-claim",
        data={
            "challenge_id": challenge["challenge_id"],
            "order_id": challenge.get("order_id", "DH-240117"),
            "description": "Miệng bát bị mẻ",
            "captured_at": ["2026-11-27T07:03:10.000Z"] * len(images),
        },
        files=[("images", image) for image in images],
    )


def assert_error(res, status: int, code: str) -> dict:
    assert res.status_code == status
    error = res.json()["error"]
    assert error["code"] == code
    assert error["message"]
    assert error["request_id"].startswith("req_")
    assert res.headers["X-Request-ID"] == error["request_id"]
    return error


def test_health(client: TestClient) -> None:
    res = client.get(f"{API}/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert res.headers["X-Request-ID"].startswith("req_")


def test_routes_require_prefix(client: TestClient) -> None:
    assert_error(client.get("/health"), 404, "not_found")


def test_challenge_shape_and_ttl(client: TestClient) -> None:
    challenge = new_challenge(client)
    assert {"challenge_id", "code", "gesture", "angle", "expires_at"} <= set(challenge)
    assert len(challenge["code"]) == 3 and challenge["code"].isdigit()
    expires = datetime.fromisoformat(challenge["expires_at"].replace("Z", "+00:00"))
    assert 118 <= (expires - datetime.now(UTC)).total_seconds() <= 121


def test_challenge_ids_unique(client: TestClient) -> None:
    ids = {new_challenge(client, "DH-240093")["challenge_id"] for _ in range(100)}
    assert len(ids) == 100


def test_new_challenge_invalidates_old_unused_one(client: TestClient) -> None:
    old = new_challenge(client, "DH-240081")
    new_challenge(client, "DH-240081")
    error = assert_error(submit(client, old), 404, "not_found")
    assert error["details"] == {"resource": "challenge"}


def test_unknown_order(client: TestClient) -> None:
    error = assert_error(client.post(f"{API}/challenge", json={"order_id": "DH-000000"}), 404, "not_found")
    assert error["details"] == {"resource": "order"}


def test_missing_body_is_invalid_request(client: TestClient) -> None:
    assert_error(client.post(f"{API}/challenge", json={}), 400, "invalid_request")


def test_verify_claim_happy_path(client: TestClient) -> None:
    res = submit(client, new_challenge(client))
    assert res.status_code == 200
    body = res.json()
    assert body["claim_id"].startswith("clm_")
    assert body["order_id"] == "DH-240117"
    assert body["status"] == "pending_review"
    assert body["seller_decision"] == "pending"
    assert body["verdict"] in {"TRUSTED", "NEED_MORE_EVIDENCE", "SUSPECTED_FAKE"}
    assert [signal["id"] for signal in body["signals"]] == SIGNAL_ORDER
    assert all(isinstance(signal["regions"], list) for signal in body["signals"])
    assert sum(signal["weight"] for signal in body["signals"]) == 100
    assert [item["image_index"] for item in body["evidence"]] == [0, 1, 2]
    assert body["evidence"][0]["captured_at"] == "2026-11-27T07:03:10.000Z"
    assert "images" not in body


def test_free_object_marks_product_match_not_applicable(client: TestClient) -> None:
    body = submit(client, new_challenge(client, "DH-FREE")).json()
    product = next(signal for signal in body["signals"] if signal["id"] == "product_match")
    assert product["status"] == "not_applicable"
    assert product["weight"] == 0
    assert sum(signal["weight"] for signal in body["signals"]) == pytest.approx(100, abs=0.2)


def test_challenge_replayed(client: TestClient) -> None:
    challenge = new_challenge(client)
    assert submit(client, challenge).status_code == 200
    assert_error(submit(client, challenge), 409, "challenge_replayed")


def test_challenge_expired(client: TestClient, store: MemoryStore) -> None:
    challenge = new_challenge(client)
    store.challenges[challenge["challenge_id"]].expires_at = datetime.now(UTC) - timedelta(seconds=16)
    assert_error(submit(client, challenge), 410, "challenge_expired")


def test_upload_grace_period(client: TestClient, store: MemoryStore) -> None:
    challenge = new_challenge(client)
    store.challenges[challenge["challenge_id"]].expires_at = datetime.now(UTC) - timedelta(seconds=10)
    assert submit(client, challenge).status_code == 200


def test_challenge_for_other_order(client: TestClient) -> None:
    challenge = new_challenge(client, "DH-240088")
    challenge["order_id"] = "DH-240117"
    assert_error(submit(client, challenge), 400, "invalid_request")


@pytest.mark.parametrize("count", [2, 4])
def test_exactly_three_images(client: TestClient, count: int) -> None:
    images = [("x.jpg", JPEG, "image/jpeg")] * count
    error = assert_error(submit(client, new_challenge(client), images=images), 422, "validation_error")
    assert error["details"]["field"] == "images"


def test_not_an_image(client: TestClient) -> None:
    images = [("1.jpg", b"not an image", "image/jpeg"), *THREE_IMAGES[1:]]
    assert_error(submit(client, new_challenge(client), images=images), 422, "validation_error")


def test_image_too_large(client: TestClient) -> None:
    big = b"\xff\xd8\xff" + b"0" * int(1.5 * 1024 * 1024)
    images = [("1.jpg", big, "image/jpeg"), *THREE_IMAGES[1:]]
    error = assert_error(submit(client, new_challenge(client), images=images), 413, "file_too_large")
    assert error["details"]["image_index"] == 0


def test_bad_image_does_not_burn_challenge(client: TestClient) -> None:
    challenge = new_challenge(client)
    submit(client, challenge, images=THREE_IMAGES[:1])
    assert submit(client, challenge).status_code == 200


def test_cors_allows_localhost_and_authorization_header(client: TestClient) -> None:
    allowed = client.options(
        f"{API}/challenge",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "authorization" in allowed.headers.get("access-control-allow-headers", "").lower()
    blocked = client.options(
        f"{API}/challenge",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in blocked.headers


def test_cors_exposes_request_id_on_errors(client: TestClient) -> None:
    res = client.post(f"{API}/challenge", json={}, headers={"Origin": "http://localhost:3000"})
    assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "x-request-id" in res.headers.get("access-control-expose-headers", "").lower()


def test_eval_challenges_use_backend_gestures_and_angles() -> None:
    """Ca đánh giá phải dùng đúng cử chỉ và góc backend có thể cấp."""
    import json
    from pathlib import Path

    from app.ai.prompts import GESTURE_KEYS
    from app.services.challenges import ANGLES

    cases = Path(__file__).resolve().parents[2] / "eval" / "cases"
    if not cases.is_dir():
        pytest.skip("Không có thư mục eval/cases")
    for meta_path in cases.glob("*/meta.json"):
        challenge = json.loads(meta_path.read_text(encoding="utf-8"))["challenge"]
        if challenge is None:
            continue
        # null nghĩa là ảnh quá mờ, không đọc được.
        assert challenge["gesture"] in (*GESTURE_KEYS, None), meta_path
        assert challenge["angle"] in ANGLES, meta_path
        assert challenge["code"] is None or (len(challenge["code"]) == 3 and challenge["code"].isdigit())


def test_ok_sign_is_never_issued(client: TestClient) -> None:
    gestures = {new_challenge(client, "DH-240093")["gesture"] for _ in range(60)}
    assert "Làm dấu OK" not in gestures
    assert len(gestures) == 4
