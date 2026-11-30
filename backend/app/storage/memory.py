"""Lưu trữ trong bộ nhớ, an toàn khi nhiều luồng cùng gọi. Chỉ dùng cho test và chạy thử không có DB."""

import threading
from datetime import UTC, datetime, timedelta

from app.storage.base import ChallengeRecord, OrderQuery, OrderRecord, StoreUnavailableError

# Cùng dữ liệu với migrations/001_init.sql sau khi chạy 002_san_pham_that.sql:
# (mã, sản phẩm, phân loại, giá, phí ship, shop, nhãn shop, danh mục, đặt cách đây n ngày, lỗi hoàn)
DEMO_ORDER_SEED = (
    ("DH-240093", "Áo ba lỗ nam cotton gân", "Trắng, Size L", 59000, 15000,
     "NVDIA SHOP", "Star Shop", "shirt", 9, ["Rách, lỗi may", "Bẩn, ố vải", "Sai kích thước", "Khác"]),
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
    ("DH-FREE", "Đồ vật bất kỳ", "Chế độ thử cho giám khảo", 0, 0,
     "Thật Không? Demo", None, "cup", 0, ["Hỏng, vỡ", "Trầy xước", "Khác"]),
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
