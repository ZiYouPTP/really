"""BE-06: GET /demo-cases, POST /demo/{case_id}/verify, POST /eval/verify."""

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.storage import MemoryStore
from app.storage.base import DemoCaseRecord
from tests.conftest import CLAIM_IMAGES, TEST_SETTINGS

API = "/api/v1"
ADMIN_KEY = "admin-key-" + "k" * 30
FILES = [("images", (f"{i}.jpg", data, "image/jpeg")) for i, data in enumerate(CLAIM_IMAGES)]


@pytest.fixture
def demo_store(store: MemoryStore, nova) -> MemoryStore:
    paths = [f"demo/demo-bat-that/{i}.jpg" for i in range(3)]
    for path, data in zip(paths, CLAIM_IMAGES, strict=True):
        store.files[("product-images", path)] = data
    store.demo_cases["demo-bat-that"] = DemoCaseRecord(
        case_id="demo-bat-that",
        title="Bát mẻ thật",
        description="Người mua chụp đúng thử thách",
        order_id="DH-240117",
        code="268",
        gesture="Giơ ngón cái",
        angle="Chụp nghiêng",
        image_paths=paths,
        thumbnail_path=paths[2],
        expected_verdict="TRUSTED",
    )
    nova.read_challenge = False
    nova.evidence.update(code_image2="268", gesture_image1="thumbs_up", angle_image2="side")
    return store


@pytest.fixture
def admin_settings():
    settings = TEST_SETTINGS.model_copy(update={"admin_key": ADMIN_KEY})
    app.dependency_overrides[get_settings] = lambda: settings
    return settings


def test_list_demo_cases_hides_expected_verdict(anon_client: TestClient, demo_store: MemoryStore) -> None:
    res = anon_client.get(f"{API}/demo-cases")
    assert res.status_code == 200
    [case] = res.json()
    assert case["case_id"] == "demo-bat-that"
    assert case["thumbnail_url"] == "memory://product-images/demo/demo-bat-that/2.jpg"
    assert "expected_verdict" not in case
    assert "code" not in case


def test_demo_verify_runs_pipeline_without_login(anon_client: TestClient, demo_store: MemoryStore) -> None:
    res = anon_client.post(f"{API}/demo/demo-bat-that/verify")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "demo"
    assert body["verdict"] == "TRUSTED"
    assert body["buyer_id"] == "usr_guest"
    assert [e["url"] for e in body["evidence"]] == [
        f"memory://product-images/demo/demo-bat-that/{i}.jpg" for i in range(3)
    ]
    assert demo_store.orders["DH-240117"].status == "delivered"  # demo không đổi trạng thái đơn
    assert demo_store.claims[body["claim_id"]].source == "demo"


def test_demo_verify_unknown_case(anon_client: TestClient, demo_store: MemoryStore) -> None:
    res = anon_client.post(f"{API}/demo/khong-co/verify")
    assert res.status_code == 404
    assert res.json()["error"]["details"] == {"resource": "demo_case"}


def post_eval(client: TestClient, key: str | None = ADMIN_KEY, **fields):
    data = {"order_id": "DH-240117", "code": "268", "gesture": "Giơ ngón cái", "angle": "Chụp nghiêng"}
    data.update(fields)
    headers = {"X-Admin-Key": key} if key else {}
    return client.post(f"{API}/eval/verify", data=data, files=FILES, headers=headers)


def test_eval_requires_admin_key(anon_client: TestClient, admin_settings, demo_store) -> None:
    assert post_eval(anon_client, key=None).status_code == 401
    assert post_eval(anon_client, key="sai").status_code == 401


def test_eval_closed_when_admin_key_unset(anon_client: TestClient, demo_store) -> None:
    assert post_eval(anon_client, key="").status_code == 401
    assert post_eval(anon_client, key="anything").status_code == 401


def test_eval_verify(anon_client: TestClient, admin_settings, demo_store: MemoryStore) -> None:
    res = post_eval(anon_client)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "eval"
    assert body["verdict"] == "TRUSTED"
    assert isinstance(body["latency_ms"], int)
    assert all(e["url"] is None for e in body["evidence"])  # không lưu ảnh eval
    assert demo_store.orders["DH-240117"].status == "delivered"
    # Gọi lại với cùng mã vẫn được: bỏ qua quy tắc dùng một lần.
    assert post_eval(anon_client).status_code == 200


@pytest.mark.parametrize(
    "fields", [{"code": "12"}, {"code": "abc"}, {"gesture": "Vẫy tay"}, {"angle": "Chụp từ dưới lên"}]
)
def test_eval_rejects_bad_challenge(
    anon_client: TestClient, admin_settings, demo_store, fields: dict
) -> None:
    res = post_eval(anon_client, **fields)
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "invalid_request"


def test_eval_unknown_order(anon_client: TestClient, admin_settings, demo_store) -> None:
    assert post_eval(anon_client, order_id="DH-000000").status_code == 404
