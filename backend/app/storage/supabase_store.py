"""Lưu trữ trên Supabase Postgres qua PostgREST (thư viện supabase).

Khóa service_role bỏ qua Row Level Security; chỉ dùng ở backend, không bao giờ gửi cho frontend.
"""

from datetime import datetime
from typing import Any

from supabase import Client, create_client

from app.storage.base import ChallengeRecord, OrderRecord, StoreUnavailableError


def _parse_time(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def _iso(value: datetime) -> str:
    return value.isoformat()


class SupabaseStore:
    def __init__(self, url: str, service_key: str) -> None:
        # Tạo client lúc dùng lần đầu, để thiếu cấu hình chỉ làm request lỗi (503/500) chứ không làm sập app.
        self._url = url
        self._service_key = service_key
        self._client_instance: Client | None = None

    @property
    def _client(self) -> Client:
        if self._client_instance is None:
            if not self._url or not self._service_key:
                raise StoreUnavailableError("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_KEY")
            try:
                self._client_instance = create_client(self._url, self._service_key)
            except Exception as exc:
                raise StoreUnavailableError("Không tạo được kết nối Supabase") from exc
        return self._client_instance

    def _run(self, query: Any) -> list[dict[str, Any]]:
        try:
            return query.execute().data or []
        except Exception as exc:  # lỗi mạng, lỗi PostgREST, bảng chưa tạo
            # Không đưa chi tiết lỗi (có thể chứa URL) ra ngoài; chỉ giữ loại lỗi.
            raise StoreUnavailableError(type(exc).__name__) from exc

    def ping(self) -> None:
        self._run(self._client.table("orders").select("id").limit(1))

    def get_order(self, order_id: str) -> OrderRecord | None:
        rows = self._run(
            self._client.table("orders").select("id,status,return_deadline").eq("id", order_id).limit(1)
        )
        if not rows:
            return None
        row = rows[0]
        return OrderRecord(
            id=row["id"], status=row["status"], return_deadline=_parse_time(row.get("return_deadline"))
        )

    def delete_unused_challenges(self, order_id: str) -> None:
        self._run(self._client.table("challenges").delete().eq("order_id", order_id).is_("used_at", "null"))

    def insert_challenge(self, challenge: ChallengeRecord) -> None:
        self._run(
            self._client.table("challenges").insert(
                {
                    "challenge_id": challenge.challenge_id,
                    "order_id": challenge.order_id,
                    "user_id": challenge.user_id,
                    "code": challenge.code,
                    "gesture": challenge.gesture,
                    "angle": challenge.angle,
                    "issued_at": _iso(challenge.issued_at),
                    "expires_at": _iso(challenge.expires_at),
                }
            )
        )

    def get_challenge(self, challenge_id: str) -> ChallengeRecord | None:
        rows = self._run(
            self._client.table("challenges").select("*").eq("challenge_id", challenge_id).limit(1)
        )
        if not rows:
            return None
        row = rows[0]
        return ChallengeRecord(
            challenge_id=row["challenge_id"],
            order_id=row["order_id"],
            code=row["code"],
            gesture=row["gesture"],
            angle=row["angle"],
            issued_at=_parse_time(row["issued_at"]),
            expires_at=_parse_time(row["expires_at"]),
            used_at=_parse_time(row.get("used_at")),
            user_id=row.get("user_id"),
        )

    def mark_challenge_used(self, challenge_id: str, order_id: str, used_at: datetime) -> bool:
        # Một câu UPDATE ... WHERE used_at IS NULL: Postgres khóa dòng, nên khi 2 request cùng chạy
        # chỉ một request thấy used_at còn null và cập nhật được; request kia nhận 0 dòng.
        rows = self._run(
            self._client.table("challenges")
            .update({"used_at": _iso(used_at)})
            .eq("challenge_id", challenge_id)
            .eq("order_id", order_id)
            .is_("used_at", "null")
        )
        return len(rows) == 1
