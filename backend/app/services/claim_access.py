"""Xem khiếu nại theo vai và quyết định của người bán (hợp đồng v1.2, mục 5)."""

from datetime import UTC, datetime

from app.auth.users import DemoUser
from app.errors import ApiError
from app.schemas import ClaimPage, DecisionResponse
from app.services.claims import claims_with_urls
from app.services.orders import MAX_PAGE_SIZE, to_order
from app.services.verification import FREE_ORDER_ID
from app.storage.base import ClaimQuery, ClaimRecord, Store

# Quyết định của người bán -> trạng thái đơn (chỉ áp cho khiếu nại thật, nguồn live).
ORDER_STATUS_AFTER = {"approved": "refunded", "rejected": "delivered", "retake_requested": "delivered"}


def can_view(user: DemoUser, claim: ClaimRecord) -> bool:
    if user.role == "admin":
        return True
    if user.role == "seller":
        return claim.seller_id == user.id
    return claim.buyer_id == user.id


def list_claims_for(
    user: DemoUser,
    store: Store,
    *,
    status: str | None,
    seller_decision: str | None,
    order_id: str | None,
    source: str | None,
    page: int,
    page_size: int,
) -> ClaimPage:
    page = max(page, 1)
    page_size = min(max(page_size, 1), MAX_PAGE_SIZE)
    query = ClaimQuery(
        status=status,
        seller_decision=seller_decision,
        order_id=order_id,
        source=source,
        offset=(page - 1) * page_size,
        limit=page_size,
    )
    if user.role == "buyer":
        query.buyer_id = user.id
    elif user.role == "seller":
        query.seller_id = user.id
    records, total = store.list_claims(query)
    return ClaimPage(
        items=claims_with_urls(store, records),
        total=total,
        page=page,
        page_size=page_size,
        has_more=query.offset + len(records) < total,
    )


def _visible_claim(user: DemoUser, claim_id: str, store: Store) -> ClaimRecord:
    record = store.get_claim(claim_id)
    if record is None:
        raise ApiError("not_found", 404, "Không tìm thấy khiếu nại này", {"resource": "claim"})
    if not can_view(user, record):
        raise ApiError("forbidden", 403, "Bạn không có quyền xem khiếu nại này")
    return record


def get_claim_for(user: DemoUser, claim_id: str, store: Store):
    return claims_with_urls(store, [_visible_claim(user, claim_id, store)])[0]


def decide(
    user: DemoUser, claim_id: str, decision: str, note: str | None, store: Store, now: datetime | None = None
) -> DecisionResponse:
    if user.role not in ("seller", "admin"):
        raise ApiError("forbidden", 403, "Chỉ người bán hoặc admin được quyết định khiếu nại")
    record = _visible_claim(user, claim_id, store)
    if record.status != "pending_review":
        raise ApiError(
            "invalid_state_transition",
            409,
            "Khiếu nại này đã được xử lý hoặc chưa thẩm định xong",
            {"status": record.status},
        )
    note = note.strip() if note and note.strip() else None
    if not store.decide_claim(claim_id, decision, note, user.id, now or datetime.now(UTC)):
        # Người khác vừa quyết định trước trong khoảnh khắc giữa lúc đọc và lúc ghi.
        raise ApiError("invalid_state_transition", 409, "Khiếu nại này vừa được xử lý", {"status": "decided"})
    if record.source == "live" and record.order_id != FREE_ORDER_ID:
        store.set_order_status(record.order_id, ORDER_STATUS_AFTER[decision])
    order = store.get_order(record.order_id)
    if order is None:
        raise ApiError("not_found", 404, "Không tìm thấy đơn hàng này", {"resource": "order"})
    claim = claims_with_urls(store, [store.get_claim(claim_id)])[0]
    return DecisionResponse(claim=claim, order=to_order(order))
