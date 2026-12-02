"""Fixture dùng chung: cấu hình test, MemoryStore, client đã đăng nhập. Không gọi Supabase thật."""

import io
import random

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.ai.bedrock import ModelReply, get_nova_client
from app.ai.references import get_reference_loader
from app.auth.tokens import issue_token
from app.auth.users import DEMO_USERS
from app.config import Settings, get_settings
from app.main import app
from app.rate_limit import ALL_LIMITERS, challenge_limiter, verify_limiter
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


def make_image(seed: int, fmt: str = "JPEG", size: tuple[int, int] = (64, 48)) -> bytes:
    """Ảnh thật (giải mã được) và khác nhau theo seed, để pháp y không coi là trùng nhau."""
    rng = random.Random(seed)
    image = Image.new("RGB", size)
    image.putdata(
        [(rng.randrange(256), rng.randrange(256), rng.randrange(256)) for _ in range(size[0] * size[1])]
    )
    out = io.BytesIO()
    image.save(out, fmt)
    return out.getvalue()


JPEG = make_image(1)
PNG = make_image(2, "PNG")
CLAIM_IMAGES = [make_image(10), make_image(11), make_image(12)]

GOOD_EVIDENCE = {
    "image_quality": "ok",
    "code_image2": None,  # FakeNova điền mã của thử thách mới nhất nếu read_code=True
    "code_other": None,
    "gesture_image1": None,
    "gesture_image2": "none",
    "angle_image2": None,
    "same_item_all_images": 90,
    "same_session": 90,
    "damage_visible": True,
    "damage_type": "chip",
    "damage_plausibility": 85,
    "editing_signs": 5,
    "code_box": [0.6, 0.6, 0.2, 0.15],
    "damage_box": [0.3, 0.3, 0.3, 0.3],
    "instruction_text_seen": False,
}


class FakeNova:
    """Thay NovaClient: trả quan sát cố định; mặc định đọc đúng thử thách mới nhất trong store."""

    def __init__(self, store: MemoryStore) -> None:
        self.store = store
        self.evidence: dict = dict(GOOD_EVIDENCE)
        self.product: dict = {"same_product": 88, "instruction_text_seen": False}
        self.read_challenge = True
        self.calls: list[tuple[str, str, int]] = []

    def ask_json(self, system: str, prompt: str, images: list, **_: object) -> ModelReply:
        self.calls.append((system, prompt, len(images)))
        if "same_product" in prompt:
            return ModelReply(data=dict(self.product), latency_ms=5, attempts=1)
        data = dict(self.evidence)
        if self.read_challenge and self.store.challenges:
            from app.ai.prompts import ANGLE_KEYS, GESTURE_KEYS

            latest = max(self.store.challenges.values(), key=lambda c: c.issued_at)
            data["code_image2"] = data["code_image2"] or latest.code
            data["gesture_image1"] = data["gesture_image1"] or GESTURE_KEYS[latest.gesture]
            data["angle_image2"] = data["angle_image2"] or ANGLE_KEYS[latest.angle]
        if "extended_fingers" in prompt:  # lần hỏi riêng về cử chỉ ở ảnh [1]
            data = {"gesture": data["gesture_image1"], "extended_fingers": data.get("fingers_image1")}
        return ModelReply(data=data, latency_ms=5, attempts=1)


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
def nova(store: MemoryStore) -> FakeNova:
    return FakeNova(store)


@pytest.fixture
def listing() -> list[bytes]:
    """Ảnh shop đăng bán mà loader giả trả về (để trống thì product_match là not_applicable)."""
    return [make_image(100), make_image(101)]


@pytest.fixture
def anon_client(store: MemoryStore, nova: FakeNova, listing: list[bytes]):
    """Client chưa đăng nhập; Store, Settings, Nova và ảnh shop được thay bằng bản test."""
    for limiter in ALL_LIMITERS:
        limiter.reset()
    # Test tạo nhiều thử thách liên tiếp; giới hạn theo IP có test riêng.
    challenge_limiter.max_requests, verify_limiter.max_requests = 10_000, 10_000
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    app.dependency_overrides[get_nova_client] = lambda: nova
    app.dependency_overrides[get_reference_loader] = lambda: lambda urls: list(listing)
    yield TestClient(app)
    app.dependency_overrides.clear()
    challenge_limiter.max_requests, verify_limiter.max_requests = 30, 30
    for limiter in ALL_LIMITERS:
        limiter.reset()


@pytest.fixture
def client(anon_client: TestClient) -> TestClient:
    """Client đã đăng nhập bằng tài khoản người mua demo."""
    anon_client.headers.update(auth("buyer"))
    return anon_client
