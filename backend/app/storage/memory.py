"""Lưu trữ trong bộ nhớ, an toàn khi nhiều luồng cùng gọi. Chỉ dùng cho test và chạy thử không có DB."""

import threading
from datetime import UTC, datetime, timedelta

from app.orders import DEMO_ORDER_IDS
from app.storage.base import ChallengeRecord, OrderRecord, StoreUnavailableError


class MemoryStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.orders: dict[str, OrderRecord] = {}
        self.challenges: dict[str, ChallengeRecord] = {}
        self.healthy = True

    @classmethod
    def with_demo_orders(cls) -> "MemoryStore":
        store = cls()
        deadline = datetime.now(UTC) + timedelta(days=14)
        for order_id in DEMO_ORDER_IDS:
            store.orders[order_id] = OrderRecord(id=order_id, status="delivered", return_deadline=deadline)
        return store

    def ping(self) -> None:
        if not self.healthy:
            raise StoreUnavailableError("MemoryStore đang giả lập DB lỗi")

    def get_order(self, order_id: str) -> OrderRecord | None:
        return self.orders.get(order_id)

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
