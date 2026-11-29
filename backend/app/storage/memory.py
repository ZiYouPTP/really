"""Lưu trữ trong bộ nhớ, an toàn khi nhiều luồng cùng gọi. Chỉ dùng cho test và chạy thử không có DB."""

import threading
from datetime import UTC, datetime, timedelta

from app.storage.base import ChallengeRecord, OrderQuery, OrderRecord, StoreUnavailableError

# Cùng dữ liệu với phần seed của migrations/001_init.sql:
# (mã, sản phẩm, phân loại, giá, phí ship, shop, nhãn shop, danh mục, đặt cách đây n ngày, lỗi hoàn)
DEMO_ORDER_SEED = (
    ("DH-240093", "Áo sơ mi linen tay dài cổ đứng", "Trắng ngà, Size M", 289000, 15000,
     "Gốm Lam Thủy", "Star Shop", "shirt", 9, ["Rách, lỗi may", "Sai kích thước / mẫu", "Sai màu", "Bẩn, ố vải"]),
    ("DH-240112", "Quần Jean Ống Suông Xám Bạc Form Rộng", "Xám Bạc - Premium, Size 30", 205000, 0,
     "Gốm Lam Thủy", "Star Shop", "pants", 8, ["Rách, lỗi may", "Sai kích thước / mẫu", "Sai màu", "Bẩn, ố vải"]),
    ("DH-240117", "Cốc sứ men lam thủ công 350 ml", "Màu lam ngọc, có quai", 129000, 0,
     "Gốm Lam Thủy", "Star Shop", "cup", 7, ["Vỡ, mẻ", "Nứt men", "Sai màu", "Thiếu phụ kiện"]),
    ("DH-240088", "Tai nghe chụp tai không dây chống ồn ANC", "Đen nhám, bản kèm hộp cứng", 690000, 0,
     "Gốm Lam Thủy", "Mall", "headphones", 4, ["Lỗi kết nối / âm thanh", "Trầy xước, móp", "Thiếu phụ kiện", "Sai màu"]),
    ("DH-240081", "Bó hồng đỏ 20 bông gói giấy kraft", "Giao hỏa tốc trong ngày", 450000, 0,
     "Gốm Lam Thủy", None, "flower", 3, ["Héo, hỏng", "Dập cánh", "Thiếu số lượng", "Sai mẫu bó"]),
    ("DH-240064", "Pin sạc dự phòng 20000mAh sạc nhanh PD 22.5W", "Xanh dương nhạt, kèm cáp C", 409000, 0,
     "BESTON BATTERY", "Mall", "powerbank", 6, ["Không lên nguồn", "Trầy xước, móp", "Thiếu phụ kiện", "Sai mẫu"]),
    ("DH-FREE", "Đồ vật bất kỳ", "Chế độ thử cho giám khảo", 0, 0,
     "Thật Không? Demo", None, "cup", 0, ["Vỡ, mẻ", "Trầy xước, móp"]),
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
