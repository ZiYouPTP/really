"""Lưu trữ trên Supabase Postgres qua PostgREST (thư viện supabase).

Khóa service_role bỏ qua Row Level Security; chỉ dùng ở backend, không bao giờ gửi cho frontend.
"""

import re
from datetime import datetime
from typing import Any

from supabase import Client, create_client

from app.storage.base import (
    ChallengeRecord,
    ClaimQuery,
    ClaimRecord,
    DemoCaseRecord,
    OrderQuery,
    OrderRecord,
    SignalRecord,
    StoreUnavailableError,
)


def _parse_time(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def _iso(value: datetime) -> str:
    return value.isoformat()


ORDER_COLUMNS = (
    "id,product,description,variant,quantity,price,shipping_fee,total_price,shop,shop_badge,"
    "seller_id,buyer_id,buyer_name,status,category,image_urls,ordered_at,delivered_at,"
    "return_deadline,return_issues"
)


def _order_from_row(row: dict[str, Any]) -> OrderRecord:
    return OrderRecord(
        id=row["id"],
        status=row["status"],
        return_deadline=_parse_time(row.get("return_deadline")),
        buyer_id=row["buyer_id"],
        seller_id=row["seller_id"],
        product=row["product"],
        description=row.get("description"),
        variant=row.get("variant"),
        quantity=row["quantity"],
        price=row["price"],
        shipping_fee=row["shipping_fee"],
        total_price=row["total_price"],
        shop=row["shop"],
        shop_badge=row.get("shop_badge"),
        buyer_name=row.get("buyer_name"),
        category=row["category"],
        image_urls=list(row.get("image_urls") or []),
        ordered_at=_parse_time(row.get("ordered_at")),
        delivered_at=_parse_time(row.get("delivered_at")),
        return_issues=list(row.get("return_issues") or []),
    )


CLAIM_BUCKET = "claim-images"
# orders!inner để lọc khiếu nại theo người bán của đơn (bảng claims không có seller_id).
CLAIM_SELECT = "*,claim_signals(*),orders!inner(seller_id)"
SIGNAL_ORDER = ("challenge", "product_match", "angle_consistency", "damage_plausibility", "forensics")


def _claim_from_row(row: dict[str, Any]) -> ClaimRecord:
    signals = sorted(
        row.get("claim_signals") or [],
        key=lambda s: SIGNAL_ORDER.index(s["signal_id"]) if s["signal_id"] in SIGNAL_ORDER else 99,
    )
    order = row.get("orders") or {}
    return ClaimRecord(
        claim_id=row["claim_id"],
        order_id=row["order_id"],
        challenge_id=row.get("challenge_id"),
        buyer_id=row["buyer_id"],
        buyer_name=row.get("buyer_name"),
        description=row.get("description") or "",
        status=row["status"],
        source=row["source"],
        submitted_at=_parse_time(row["submitted_at"]),
        verdict=row.get("verdict"),
        score=row.get("score"),
        summary=row.get("summary"),
        explanation=row.get("explanation"),
        recommended_action=row.get("recommended_action"),
        suggested_reply=row.get("suggested_reply"),
        evidence=list(row.get("evidence") or []),
        signals=[
            SignalRecord(
                signal_id=s["signal_id"],
                label=s["label"],
                weight=float(s["weight"]),
                score=s["score"],
                status=s["status"],
                detail=s["detail"],
                regions=list(s.get("regions") or []),
            )
            for s in signals
        ],
        seller_decision=row.get("seller_decision") or "pending",
        seller_note=row.get("seller_note"),
        decided_by=row.get("decided_by"),
        decided_at=_parse_time(row.get("decided_at")),
        latency_ms=row.get("latency_ms"),
        model_id=row.get("model_id"),
        seller_id=order.get("seller_id"),
    )


def _demo_from_row(row: dict[str, Any]) -> DemoCaseRecord:
    return DemoCaseRecord(
        case_id=row["case_id"],
        title=row["title"],
        description=row["description"],
        order_id=row["order_id"],
        code=row["code"],
        gesture=row["gesture"],
        angle=row["angle"],
        image_paths=list(row.get("image_paths") or []),
        thumbnail_path=row.get("thumbnail_path"),
        expected_verdict=row.get("expected_verdict"),
        sort_order=row.get("sort_order") or 0,
    )


def _search_term(q: str | None) -> str:
    """Giữ chữ, số, khoảng trắng và gạch ngang.

    Bỏ dấu phẩy, ngoặc, dấu * để chuỗi tìm kiếm không phá cú pháp bộ lọc or() của PostgREST.
    """
    if not q:
        return ""
    return re.sub(r"[^\w\s-]", "", q, flags=re.UNICODE).strip()[:60]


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
        rows = self._run(self._client.table("orders").select(ORDER_COLUMNS).eq("id", order_id).limit(1))
        return _order_from_row(rows[0]) if rows else None

    def list_orders(self, query: OrderQuery) -> tuple[list[OrderRecord], int]:
        request = self._client.table("orders").select(ORDER_COLUMNS, count="exact")
        if query.buyer_id:
            request = request.eq("buyer_id", query.buyer_id)
        if query.seller_id:
            request = request.eq("seller_id", query.seller_id)
        if query.status:
            request = request.eq("status", query.status)
        needle = _search_term(query.q)
        if needle:
            columns = ("id", "product", "shop", "variant")
            request = request.or_(",".join(f"{column}.ilike.*{needle}*" for column in columns))
        request = request.order("ordered_at", desc=True).order("id", desc=True)
        request = request.range(query.offset, query.offset + query.limit - 1)
        try:
            response = request.execute()
        except Exception as exc:
            raise StoreUnavailableError(type(exc).__name__) from exc
        rows = response.data or []
        return [_order_from_row(row) for row in rows], response.count or 0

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

    def set_order_status(self, order_id: str, status: str) -> None:
        self._run(self._client.table("orders").update({"status": status}).eq("id", order_id))

    # Ảnh

    def _storage(self, bucket: str) -> Any:
        return self._client.storage.from_(bucket)

    def save_claim_images(self, claim_id: str, images: list[bytes]) -> list[str]:
        bucket = self._storage(CLAIM_BUCKET)
        paths = []
        for index, data in enumerate(images):
            extension, content_type = (
                ("png", "image/png") if data.startswith(b"\x89PNG") else ("jpg", "image/jpeg")
            )
            path = f"{claim_id}/{index}.{extension}"
            try:
                bucket.upload(path, data, {"content-type": content_type, "upsert": "true"})
            except Exception as exc:
                raise StoreUnavailableError(type(exc).__name__) from exc
            paths.append(path)
        return paths

    def signed_urls(self, paths: list[str], expires_seconds: int = 600) -> dict[str, str]:
        if not paths:
            return {}
        try:
            items = self._storage(CLAIM_BUCKET).create_signed_urls(paths, expires_seconds)
        except Exception:
            return {}  # thiếu URL ảnh không được làm hỏng cả danh sách khiếu nại
        return {
            item["path"]: item["signedURL"] for item in items if item.get("signedURL") and item.get("path")
        }

    def download_images(self, bucket: str, paths: list[str]) -> list[bytes]:
        storage = self._storage(bucket)
        try:
            return [storage.download(path) for path in paths]
        except Exception as exc:
            raise StoreUnavailableError(type(exc).__name__) from exc

    def public_url(self, bucket: str, path: str) -> str:
        return self._storage(bucket).get_public_url(path).rstrip("?")

    # Khiếu nại

    def insert_claim(self, claim: ClaimRecord) -> None:
        row = {
            "claim_id": claim.claim_id,
            "order_id": claim.order_id,
            "challenge_id": claim.challenge_id,
            "buyer_id": claim.buyer_id,
            "buyer_name": claim.buyer_name,
            "description": claim.description,
            "status": claim.status,
            "source": claim.source,
            "submitted_at": _iso(claim.submitted_at),
            "verdict": claim.verdict,
            "score": claim.score,
            "summary": claim.summary,
            "explanation": claim.explanation,
            "recommended_action": claim.recommended_action,
            "suggested_reply": claim.suggested_reply,
            "evidence": claim.evidence,
            "seller_decision": claim.seller_decision,
            "latency_ms": claim.latency_ms,
            "model_id": claim.model_id,
        }
        self._run(self._client.table("claims").insert(row))
        if claim.signals:
            self._run(
                self._client.table("claim_signals").insert(
                    [
                        {
                            "claim_id": claim.claim_id,
                            "signal_id": signal.signal_id,
                            "label": signal.label,
                            "weight": signal.weight,
                            "score": signal.score,
                            "status": signal.status,
                            "detail": signal.detail,
                            "regions": signal.regions,
                        }
                        for signal in claim.signals
                    ]
                )
            )

    def get_claim(self, claim_id: str) -> ClaimRecord | None:
        rows = self._run(self._client.table("claims").select(CLAIM_SELECT).eq("claim_id", claim_id).limit(1))
        return _claim_from_row(rows[0]) if rows else None

    def list_claims(self, query: ClaimQuery) -> tuple[list[ClaimRecord], int]:
        request = self._client.table("claims").select(CLAIM_SELECT, count="exact")
        if query.seller_id:
            request = request.eq("orders.seller_id", query.seller_id)
        for column in ("buyer_id", "status", "seller_decision", "order_id", "source"):
            value = getattr(query, column)
            if value:
                request = request.eq(column, value)
        request = request.order("score", desc=False, nullsfirst=False).order("submitted_at", desc=True)
        request = request.range(query.offset, query.offset + query.limit - 1)
        try:
            response = request.execute()
        except Exception as exc:
            raise StoreUnavailableError(type(exc).__name__) from exc
        return [_claim_from_row(row) for row in response.data or []], response.count or 0

    def decide_claim(
        self, claim_id: str, decision: str, note: str | None, decided_by: str, decided_at: datetime
    ) -> bool:
        # UPDATE ... WHERE status = 'pending_review': hai quyết định cùng lúc thì chỉ một cái được ghi.
        rows = self._run(
            self._client.table("claims")
            .update(
                {
                    "status": decision,
                    "seller_decision": decision,
                    "seller_note": note,
                    "decided_by": decided_by,
                    "decided_at": _iso(decided_at),
                }
            )
            .eq("claim_id", claim_id)
            .eq("status", "pending_review")
        )
        return len(rows) == 1

    def recent_image_hashes(self, limit: int = 1000) -> list[int]:
        rows = self._run(
            self._client.table("claims")
            .select("evidence")
            .neq("verdict", "SUSPECTED_FAKE")
            .order("submitted_at", desc=True)
            .limit(limit)
        )
        return [
            int(item["dhash"], 16)
            for row in rows
            for item in (row.get("evidence") or [])[1:]
            if isinstance(item, dict) and item.get("dhash")
        ]

    def count_claims_since(self, since: datetime) -> int:
        request = (
            self._client.table("claims").select("claim_id", count="exact").gte("submitted_at", _iso(since))
        )
        try:
            return request.limit(1).execute().count or 0
        except Exception as exc:
            raise StoreUnavailableError(type(exc).__name__) from exc

    # Ca demo

    def list_demo_cases(self) -> list[DemoCaseRecord]:
        rows = self._run(self._client.table("demo_cases").select("*").order("sort_order").order("case_id"))
        return [_demo_from_row(row) for row in rows]

    def get_demo_case(self, case_id: str) -> DemoCaseRecord | None:
        rows = self._run(self._client.table("demo_cases").select("*").eq("case_id", case_id).limit(1))
        return _demo_from_row(rows[0]) if rows else None
