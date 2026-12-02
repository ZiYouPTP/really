"""Lưu trữ trong bộ nhớ, an toàn khi nhiều luồng cùng gọi. Chỉ dùng cho test và chạy thử không có DB."""

import copy
import threading
from datetime import UTC, datetime, timedelta

from app.storage.base import (
    ChallengeRecord,
    ClaimQuery,
    ClaimRecord,
    DemoCaseRecord,
    OrderQuery,
    OrderRecord,
    StoreUnavailableError,
)

# Cùng dữ liệu với Supabase sau migrations 001–004 (ngày đặt chỉ gần đúng):
# (mã, sản phẩm, phân loại, giá, phí ship, shop, nhãn shop, danh mục, đặt cách đây n ngày, lỗi hoàn)
DEMO_ORDER_SEED = (
    ("DH-240093", "Áo Ba Lỗ Vải Dry Gân Nhiều Màu", "Trắng, Size L", 126000, 0,
     "NVDIA SHOP", "Star Shop", "shirt", 9, ["Rách, lỗi may", "Bẩn, ố vải", "Sai kích thước", "Sai màu", "Khác"]),
    ("DH-240094", "Áo Ba Lỗ Vải Dry Gân Nhiều Màu", "Đen, Size L", 126000, 0,
     "NVDIA SHOP", "Star Shop", "shirt", 37, ["Rách, lỗi may", "Bẩn, ố vải", "Sai kích thước", "Sai màu", "Khác"]),
    ("DH-240112", "Ly thủy tinh Ice+ 250 ml", "Trong suốt, in chữ", 25000, 15000,
     "NVDIA SHOP", "Star Shop", "cup", 8, ["Vỡ, mẻ", "Nứt", "Bong chữ in", "Khác"]),
    ("DH-240117", "Bát sứ trắng trơn 11,5 cm", "Trắng, 1 cái", 35000, 15000,
     "NVDIA SHOP", "Star Shop", "cup", 7, ["Vỡ, mẻ", "Nứt", "Trầy men", "Khác"]),
    ("DH-240088", "Hộp bánh trứng Tipo 39 g", "Hộp 39 g", 12000, 15000,
     "NVDIA SHOP", "Star Shop", "cup", 4, ["Móp, rách hộp", "Bánh vỡ vụn", "Hết hạn sử dụng", "Khác"]),
    ("DH-240081", "Bó hoa mẫu đơn đỏ", "Đỏ, 1 bó", 45000, 0,
     "NVDIA SHOP", "Star Shop", "flower", 3, ["Héo, úa", "Dập cánh", "Gãy cành", "Khác"]),
    ("DH-240064", "Cành hoa bằng lăng tím", "Tím, 1 cành", 30000, 0,
     "NVDIA SHOP", "Star Shop", "flower", 6, ["Héo, úa", "Rụng hoa", "Gãy cành", "Khác"]),
    ("DH-240121", "Cốc thủy tinh có quai 350 ml", "Trong suốt, 1 cái", 39000, 15000,
     "NVDIA SHOP", "Star Shop", "cup", 14, ["Vỡ, mẻ", "Nứt", "Sai mẫu", "Khác"]),
    ("DH-240122", "Áo polo thể thao phối sọc", "Đen phối xám, Size L", 185000, 15000,
     "NVDIA SHOP", "Star Shop", "shirt", 12, ["Rách, lỗi may", "Bẩn, ố vải", "Sai màu", "Khác"]),
    ("DH-240123", "Áo polo cổ bẻ thêu chữ", "Trắng cổ nâu, Size L", 165000, 15000,
     "NVDIA SHOP", "Star Shop", "shirt", 11, ["Rách, lỗi may", "Bẩn, ố vải", "Sai kích thước", "Khác"]),
    ("DH-240124", "Quần short thể thao lưng thun", "Nâu, Size L", 115000, 15000,
     "NVDIA SHOP", "Star Shop", "pants", 10, ["Rách, lỗi may", "Bẩn, ố vải", "Sai kích thước", "Khác"]),
    ("DH-240125", "Váy dạ hội xếp nếp đính cài", "Nâu, Size M", 450000, 0,
     "NVDIA SHOP", "Star Shop", "shirt", 5, ["Rách, lỗi may", "Sai màu", "Sai mẫu", "Khác"]),
    ("DH-240126", "Váy dạ hội cổ đổ", "Đỏ rượu vang, Size M", 490000, 0,
     "NVDIA SHOP", "Star Shop", "shirt", 2, ["Rách, lỗi may", "Sai màu", "Sai mẫu", "Khác"]),
    ("DH-240127", "Váy dạ hội cổ yếm", "Đỏ rượu vang, Size M", 470000, 0,
     "NVDIA SHOP", "Star Shop", "shirt", 1, ["Rách, lỗi may", "Sai màu", "Sai mẫu", "Khác"]),
    ("DH-FREE", "Đồ vật bất kỳ", "Sản phẩm thử", 0, 0,
     "NVDIA SHOP", None, "cup", 0, ["Hỏng, vỡ", "Trầy xước", "Khác"]),
)  # fmt: skip


def _matches(order: OrderRecord, query: OrderQuery) -> bool:
    if query.buyer_id and order.buyer_id != query.buyer_id:
        return False
    if query.seller_id and order.seller_id != query.seller_id:
        return False
    if query.status and order.status != query.status:
        return False
    if query.q:
        needle = query.q.casefold()
        haystack = [order.id, order.product, order.shop, order.variant or ""]
        if not any(needle in text.casefold() for text in haystack):
            return False
    return True


class MemoryStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.orders: dict[str, OrderRecord] = {}
        self.challenges: dict[str, ChallengeRecord] = {}
        self.claims: dict[str, ClaimRecord] = {}
        self.demo_cases: dict[str, DemoCaseRecord] = {}
        self.files: dict[tuple[str, str], bytes] = {}
        self.healthy = True

    @classmethod
    def with_demo_orders(cls) -> "MemoryStore":
        store = cls()
        now = datetime.now(UTC)
        for (
            order_id,
            product,
            variant,
            price,
            ship,
            shop,
            badge,
            category,
            days_ago,
            issues,
        ) in DEMO_ORDER_SEED:
            store.orders[order_id] = OrderRecord(
                id=order_id,
                status="delivered",
                return_deadline=now + timedelta(days=14),
                buyer_id="usr_buyer_1",
                seller_id="usr_seller_1",
                product=product,
                variant=variant,
                price=price,
                shipping_fee=ship,
                total_price=price + ship,
                shop=shop,
                shop_badge=badge,
                buyer_name="Người mua demo",
                category=category,
                ordered_at=now - timedelta(days=days_ago),
                delivered_at=now - timedelta(days=max(days_ago - 3, 0)),
                return_issues=list(issues),
            )
        return store

    def ping(self) -> None:
        if not self.healthy:
            raise StoreUnavailableError("MemoryStore đang giả lập DB lỗi")

    def get_order(self, order_id: str) -> OrderRecord | None:
        return self.orders.get(order_id)

    def list_orders(self, query: OrderQuery) -> tuple[list[OrderRecord], int]:
        matched = [order for order in self.orders.values() if _matches(order, query)]
        epoch = datetime.min.replace(tzinfo=UTC)
        matched.sort(key=lambda order: (order.ordered_at or epoch, order.id), reverse=True)
        return matched[query.offset : query.offset + query.limit], len(matched)

    def delete_unused_challenges(self, order_id: str) -> None:
        with self._lock:
            stale = [
                cid for cid, c in self.challenges.items() if c.order_id == order_id and c.used_at is None
            ]
            for cid in stale:
                del self.challenges[cid]

    def insert_challenge(self, challenge: ChallengeRecord) -> None:
        with self._lock:
            self.challenges[challenge.challenge_id] = challenge

    def get_challenge(self, challenge_id: str) -> ChallengeRecord | None:
        return self.challenges.get(challenge_id)

    def mark_challenge_used(self, challenge_id: str, order_id: str, used_at: datetime) -> bool:
        with self._lock:
            challenge = self.challenges.get(challenge_id)
            if challenge is None or challenge.order_id != order_id or challenge.used_at is not None:
                return False
            challenge.used_at = used_at
            return True

    def set_order_status(self, order_id: str, status: str) -> None:
        with self._lock:
            if order_id in self.orders:
                self.orders[order_id].status = status

    def save_claim_images(self, claim_id: str, images: list[bytes]) -> list[str]:
        paths = [f"{claim_id}/{index}.jpg" for index in range(len(images))]
        with self._lock:
            for path, data in zip(paths, images, strict=True):
                self.files[("claim-images", path)] = data
        return paths

    def signed_urls(self, paths: list[str], expires_seconds: int = 600) -> dict[str, str]:
        return {
            path: f"memory://claim-images/{path}" for path in paths if ("claim-images", path) in self.files
        }

    def download_images(self, bucket: str, paths: list[str]) -> list[bytes]:
        try:
            return [self.files[(bucket, path)] for path in paths]
        except KeyError as exc:
            raise StoreUnavailableError(f"Thiếu ảnh {exc}") from exc

    def public_url(self, bucket: str, path: str) -> str:
        return f"memory://{bucket}/{path}"

    def insert_claim(self, claim: ClaimRecord) -> None:
        with self._lock:
            self.claims[claim.claim_id] = copy.deepcopy(claim)

    def _with_seller(self, claim: ClaimRecord) -> ClaimRecord:
        result = copy.deepcopy(claim)
        order = self.orders.get(claim.order_id)
        result.seller_id = order.seller_id if order else None
        return result

    def get_claim(self, claim_id: str) -> ClaimRecord | None:
        claim = self.claims.get(claim_id)
        return self._with_seller(claim) if claim else None

    def list_claims(self, query: ClaimQuery) -> tuple[list[ClaimRecord], int]:
        claims = [self._with_seller(claim) for claim in self.claims.values()]
        filters = {
            "buyer_id": query.buyer_id,
            "seller_id": query.seller_id,
            "status": query.status,
            "seller_decision": query.seller_decision,
            "order_id": query.order_id,
            "source": query.source,
        }
        for attribute, value in filters.items():
            if value:
                claims = [claim for claim in claims if getattr(claim, attribute) == value]
        claims.sort(key=lambda claim: claim.submitted_at, reverse=True)
        claims.sort(key=lambda claim: (claim.score is None, claim.score or 0))
        return claims[query.offset : query.offset + query.limit], len(claims)

    def decide_claim(
        self, claim_id: str, decision: str, note: str | None, decided_by: str, decided_at: datetime
    ) -> bool:
        with self._lock:
            claim = self.claims.get(claim_id)
            if claim is None or claim.status != "pending_review":
                return False
            claim.status = decision
            claim.seller_decision = decision
            claim.seller_note = note
            claim.decided_by = decided_by
            claim.decided_at = decided_at
            return True

    def recent_image_hashes(self, limit: int = 1000) -> list[int]:
        trusted = [claim for claim in self.claims.values() if claim.verdict != "SUSPECTED_FAKE"]
        claims = sorted(trusted, key=lambda claim: claim.submitted_at, reverse=True)[:limit]
        return [int(row["dhash"], 16) for claim in claims for row in claim.evidence[1:] if row.get("dhash")]

    def count_claims_since(self, since: datetime) -> int:
        return sum(1 for claim in self.claims.values() if claim.submitted_at >= since)

    def list_demo_cases(self) -> list[DemoCaseRecord]:
        return sorted(self.demo_cases.values(), key=lambda case: (case.sort_order, case.case_id))

    def get_demo_case(self, case_id: str) -> DemoCaseRecord | None:
        return self.demo_cases.get(case_id)
