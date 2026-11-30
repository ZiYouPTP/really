"""Đơn hàng theo v1.2: người mua thấy đơn của mình, người bán thấy đơn của shop mình, admin thấy tất cả."""

from datetime import UTC, datetime

from app.auth.users import DemoUser
from app.errors import ApiError
from app.schemas import Order, OrderPage
from app.services.challenges import can_refund, iso
from app.storage.base import OrderQuery, OrderRecord, Store

MAX_PAGE_SIZE = 50


def _iso_or_none(value: datetime | None) -> str | None:
    return iso(value) if value else None


def to_order(record: OrderRecord, now: datetime | None = None) -> Order:
    now = now or datetime.now(UTC)
    return Order(
        id=record.id,
        product=record.product,
        description=record.description,
        variant=record.variant,
        quantity=record.quantity,
        price=record.price,
        shipping_fee=record.shipping_fee,
        total_price=record.total_price,
        shop=record.shop,
        shop_badge=record.shop_badge,
        seller_id=record.seller_id,
        buyer_id=record.buyer_id,
        buyer_name=record.buyer_name,
        status=record.status,
        category=record.category,
        image_url=record.image_urls[0] if record.image_urls else None,
        image_urls=record.image_urls,
        ordered_at=_iso_or_none(record.ordered_at),
        delivered_at=_iso_or_none(record.delivered_at),
        return_deadline=_iso_or_none(record.return_deadline),
        return_issues=record.return_issues,
        can_refund=can_refund(record.status, record.return_deadline, now),
    )


def can_view(user: DemoUser, order: OrderRecord) -> bool:
    if user.role == "admin":
        return True
    if user.role == "seller":
        return order.seller_id == user.id
    return order.buyer_id == user.id


def list_orders_for(
    user: DemoUser,
    store: Store,
    *,
    status: str | None,
    q: str | None,
    page: int,
    page_size: int,
    buyer_id: str | None = None,
    seller_id: str | None = None,
) -> OrderPage:
    page = max(page, 1)
    page_size = min(max(page_size, 1), MAX_PAGE_SIZE)
    query = OrderQuery(status=status, q=q, offset=(page - 1) * page_size, limit=page_size)
    if user.role == "buyer":
        query.buyer_id = user.id  # bỏ qua buyer_id, seller_id trong query
    elif user.role == "seller":
        query.seller_id = user.id
    else:  # admin được lọc theo buyer_id, seller_id (mục 6 thỏa thuận bổ sung của frontend)
        query.buyer_id = buyer_id or None
        query.seller_id = seller_id or None

    records, total = store.list_orders(query)
    now = datetime.now(UTC)
    return OrderPage(
        items=[to_order(record, now) for record in records],
        total=total,
        page=page,
        page_size=page_size,
        has_more=query.offset + len(records) < total,
    )


def get_order_for(user: DemoUser, order_id: str, store: Store) -> Order:
    record = store.get_order(order_id)
    if record is None:
        raise ApiError("not_found", 404, "Không tìm thấy đơn hàng này", {"resource": "order"})
    if not can_view(user, record):
        raise ApiError("forbidden", 403, "Bạn không có quyền xem đơn hàng này")
    return to_order(record)
