"""Ghép kết quả AI-02 thành Claim theo hợp đồng v1.2. BE-05 thêm phần lưu ảnh và bảng claims."""

import secrets
from datetime import UTC, datetime

from app.ai.bedrock import NovaClient
from app.ai.pipeline import VerifyInput, VerifyResult, verify
from app.ai.references import ReferenceLoader
from app.auth.users import DemoUser
from app.schemas import Claim, Evidence
from app.services.challenges import iso
from app.storage.base import ChallengeRecord, OrderRecord

FREE_ORDER_ID = "DH-FREE"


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
    )


def to_claim(
    result: VerifyResult,
    *,
    order_id: str,
    buyer: DemoUser,
    description: str,
    captured_at: list[str],
    source: str = "live",
    claim_id: str | None = None,
    evidence_urls: list[str | None] | None = None,
    now: datetime | None = None,
) -> Claim:
    urls = evidence_urls or [None, None, None]
    return Claim(
        claim_id=claim_id or f"clm_{secrets.token_hex(4)}",
        order_id=order_id,
        buyer_id=buyer.id,
        buyer_name=buyer.name,
        description=description,
        status="pending_review",
        source=source,
        submitted_at=iso(now or datetime.now(UTC)),
        verdict=result.verdict,
        score=result.score,
        summary=result.summary,
        explanation=result.explanation,
        recommended_action=result.recommended_action,
        suggested_reply=result.suggested_reply,
        signals=result.signals,
        evidence=[
            Evidence(
                image_index=index,
                url=urls[index],
                captured_at=captured_at[index] if index < len(captured_at) else None,
            )
            for index in range(3)
        ],
        seller_decision="pending",
    )


def run_verification(inp: VerifyInput, nova: NovaClient, now: datetime | None = None) -> VerifyResult:
    return verify(inp, nova, now=now or datetime.now(UTC))
