"""Dựng đầu vào cho pipeline AI từ thử thách, đơn hàng và ảnh khiếu nại."""

from app.ai.pipeline import VerifyInput, claim_type_of
from app.ai.references import ReferenceLoader
from app.storage.base import ChallengeRecord, OrderRecord

FREE_ORDER_ID = "DH-FREE"


def with_issue(issue: str, description: str) -> str:
    """Ghép lý do hoàn người mua chọn vào mô tả (nếu mô tả chưa có), để lưu và suy ra loại khiếu nại."""
    issue, description = issue.strip(), description.strip()
    if not issue or issue.casefold() in description.casefold():
        return description
    return f"{issue} — {description}" if description else issue


def build_input(
    challenge: ChallengeRecord,
    order: OrderRecord,
    images: list[bytes],
    captured_at: list[str],
    description: str,
    loader: ReferenceLoader,
    *,
    check_capture_time: bool = True,
) -> VerifyInput:
    applicable = order.id != FREE_ORDER_ID
    return VerifyInput(
        order_id=order.id,
        product=order.product,
        category=order.category,
        description=description,
        code=challenge.code,
        gesture=challenge.gesture,
        angle=challenge.angle,
        issued_at=challenge.issued_at,
        images=images,
        captured_at=list(captured_at),
        listing_images=loader(order.image_urls) if applicable else [],
        product_applicable=applicable,
        check_capture_time=check_capture_time,
        variant=order.variant or "",
        claim_type=claim_type_of(description),
    )
