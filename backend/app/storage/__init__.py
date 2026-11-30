"""Lớp lưu trữ: SupabaseStore cho môi trường thật, MemoryStore cho test và chạy thử không có DB."""

from functools import lru_cache

from app.config import get_settings
from app.storage.base import ChallengeRecord, OrderRecord, Store
from app.storage.memory import MemoryStore

__all__ = ["ChallengeRecord", "MemoryStore", "OrderRecord", "Store", "get_store"]


@lru_cache
def get_store() -> Store:
    """Store dùng chung cho cả tiến trình. Test thay bằng app.dependency_overrides."""
    settings = get_settings()
    if settings.store_backend == "memory":
        return MemoryStore.with_demo_orders()
    from app.storage.supabase_store import SupabaseStore

    return SupabaseStore(settings.supabase_url, settings.supabase_service_key)
