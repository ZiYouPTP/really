from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.challenges import challenge_store

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 1000
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 1000


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def new_challenge(client: TestClient, order_id: str = "DH-240117") -> dict:
    res = client.post("/challenge", json={"order_id": order_id})
    assert res.status_code == 200
    return res.json()


def submit(client: TestClient, challenge: dict, images: list[tuple[str, bytes, str]] | None = None):
    images = images or [("1.jpg", JPEG, "image/jpeg"), ("2.png", PNG, "image/png")]
    return client.post(
        "/verify-claim",
        data={
            "challenge_id": challenge["challenge_id"],
            "order_id": challenge.get("order_id", "DH-240117"),
            "description": "Miệng cốc bị mẻ",
        },
        files=[("images", image) for image in images],
    )


def test_health(client: TestClient) -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_challenge_shape_and_ttl(client: TestClient) -> None:
    challenge = new_challenge(client)
    assert set(challenge) == {"challenge_id", "code", "gesture", "angle", "expires_at"}
    assert len(challenge["code"]) == 3 and challenge["code"].isdigit()
    expires = datetime.fromisoformat(challenge["expires_at"].replace("Z", "+00:00"))
    assert 118 <= (expires - datetime.now(UTC)).total_seconds() <= 121


def test_challenge_ids_unique(client: TestClient) -> None:
    ids = {new_challenge(client)["challenge_id"] for _ in range(100)}
    assert len(ids) == 100


def test_unknown_order(client: TestClient) -> None:
    res = client.post("/challenge", json={"order_id": "DH-000000"})
    assert res.status_code == 404
    assert res.json()["error"] == "order_not_found"


def test_missing_body_is_bad_request(client: TestClient) -> None:
    res = client.post("/challenge", json={})
    assert res.status_code == 400
    assert res.json()["error"] == "bad_request"


def test_verify_claim_happy_path(client: TestClient) -> None:
    res = submit(client, new_challenge(client))
    assert res.status_code == 200
    body = res.json()
    assert body["verdict"] in {"TRUSTED", "NEED_MORE_EVIDENCE", "SUSPECTED_FAKE"}
    assert body["claim_id"].startswith("clm_")
    assert [signal["id"] for signal in body["signals"]] == [
        "challenge",
        "product_match",
        "angle_consistency",
        "damage_plausibility",
        "forensics",
    ]
    assert sum(signal["weight"] for signal in body["signals"]) == 100


def test_free_object_marks_product_match_not_applicable(client: TestClient) -> None:
    challenge = new_challenge(client, "DH-FREE")
    challenge["order_id"] = "DH-FREE"
    body = submit(client, challenge).json()
    product = next(signal for signal in body["signals"] if signal["id"] == "product_match")
    assert product["status"] == "not_applicable"
    assert product["weight"] == 0
    assert sum(signal["weight"] for signal in body["signals"]) == pytest.approx(100, abs=0.2)


def test_challenge_used_twice(client: TestClient) -> None:
    challenge = new_challenge(client)
    assert submit(client, challenge).status_code == 200
    res = submit(client, challenge)
    assert res.status_code == 409
    assert res.json()["error"] == "challenge_used"


def test_challenge_expired(client: TestClient) -> None:
    challenge = new_challenge(client)
    stored = challenge_store._items[challenge["challenge_id"]]
    stored.expires_at = datetime.now(UTC) - timedelta(seconds=16)
    res = submit(client, challenge)
    assert res.status_code == 410
    assert res.json()["error"] == "challenge_expired"


def test_upload_grace_period(client: TestClient) -> None:
    challenge = new_challenge(client)
    stored = challenge_store._items[challenge["challenge_id"]]
    stored.expires_at = datetime.now(UTC) - timedelta(seconds=10)
    assert submit(client, challenge).status_code == 200


def test_unknown_challenge(client: TestClient) -> None:
    res = submit(client, {"challenge_id": "ch_khongco"})
    assert res.status_code == 404
    assert res.json()["error"] == "challenge_not_found"


def test_too_few_images(client: TestClient) -> None:
    res = submit(client, new_challenge(client), images=[("1.jpg", JPEG, "image/jpeg")])
    assert res.status_code == 422
    assert res.json()["error"] == "invalid_image"


def test_not_an_image(client: TestClient) -> None:
    images = [("1.jpg", b"not an image", "image/jpeg"), ("2.jpg", JPEG, "image/jpeg")]
    res = submit(client, new_challenge(client), images=images)
    assert res.status_code == 422


def test_image_too_large(client: TestClient) -> None:
    big = b"\xff\xd8\xff" + b"0" * (2 * 1024 * 1024)
    images = [("1.jpg", big, "image/jpeg"), ("2.jpg", JPEG, "image/jpeg")]
    res = submit(client, new_challenge(client), images=images)
    assert res.status_code == 422


def test_bad_image_does_not_burn_challenge(client: TestClient) -> None:
    challenge = new_challenge(client)
    submit(client, challenge, images=[("1.jpg", JPEG, "image/jpeg")])
    assert submit(client, challenge).status_code == 200


def test_cors_allows_localhost_only(client: TestClient) -> None:
    allowed = client.options(
        "/challenge",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"},
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"
    blocked = client.options(
        "/challenge",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in blocked.headers
