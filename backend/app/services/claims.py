"""Thẩm định rồi lưu ảnh và khiếu nại; chuyển đổi giữa bản ghi DB và Claim của hợp đồng v1.2."""

import logging
import secrets
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta, timezone

from app.ai.bedrock import NovaClient
from app.ai.pipeline import LABELS, WEIGHTS, VerifyInput, VerifyResult, claim_type_of, verify
from app.config import Settings
from app.errors import ApiError
from app.schemas import Claim, Evidence, Region, Signal
from app.services.challenges import iso
from app.services.verification import FREE_ORDER_ID
from app.storage.base import ClaimRecord, SignalRecord, Store, StoreUnavailableError

log = logging.getLogger(__name__)

VIETNAM = timezone(timedelta(hours=7))
FAILED_SUMMARY = "Chưa thẩm định được ảnh"


def new_claim_id() -> str:
    return f"clm_{secrets.token_hex(4)}"


def day_start(now: datetime) -> datetime:
    local = now.astimezone(VIETNAM)
    return local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)


def check_daily_cap(store: Store, settings: Settings, now: datetime) -> None:
    """Hợp đồng v1.2: tối đa 300 lần thẩm định mỗi ngày (giờ Việt Nam) cho toàn hệ thống."""
    if store.count_claims_since(day_start(now)) >= settings.daily_verification_cap:
        raise ApiError(
            "verification_unavailable",
            503,
            "Hệ thống đã dùng hết lượt thẩm định hôm nay. Thử lại vào ngày mai",
        )


def evidence_rows(
    paths: list[str | None],
    captured_at: list[str | None],
    public_urls: list[str] | None = None,
    hashes: list[int] | None = None,
) -> list[dict]:
    rows = []
    for index in range(3):
        row = {
            "image_index": index,
            "path": paths[index] if index < len(paths) else None,
            "captured_at": captured_at[index] if index < len(captured_at) else None,
        }
        if public_urls and index < len(public_urls):
            row["url"] = public_urls[index]
        if hashes and index < len(hashes):
            row["dhash"] = format(hashes[index], "x")  # để phát hiện ảnh cũ bị sửa ở các khiếu nại sau
        rows.append(row)
    return rows


def verify_and_store(
    inp: VerifyInput,
    *,
    store: Store,
    nova: NovaClient,
    settings: Settings,
    buyer_id: str,
    buyer_name: str | None,
    challenge_id: str | None,
    source: str,
    save_images: bool = True,
    public_urls: list[str] | None = None,
    now: datetime | None = None,
) -> ClaimRecord:
    """Thẩm định, lưu ảnh (song song với lúc gọi mô hình) và lưu khiếu nại.

    Mô hình lỗi: lưu khiếu nại `failed` rồi ném lại `verification_unavailable`; đơn giữ nguyên trạng thái để
    người mua lấy thử thách mới. Thành công với nguồn `live`: đơn chuyển sang `return_review`.
    """
    now = now or datetime.now(UTC)
    check_daily_cap(store, settings, now)
    try:
        inp.previous_hashes = store.recent_image_hashes()
    except StoreUnavailableError:
        inp.previous_hashes = []  # thiếu dữ liệu so sánh không được chặn việc thẩm định
    claim_id = new_claim_id()
    base = dict(
        claim_id=claim_id,
        order_id=inp.order_id,
        challenge_id=challenge_id,
        buyer_id=buyer_id,
        buyer_name=buyer_name,
        description=inp.description,
        source=source,
        submitted_at=now,
        model_id=settings.bedrock_model_id,
    )

    with ThreadPoolExecutor(max_workers=1) as pool:
        upload = pool.submit(store.save_claim_images, claim_id, inp.images) if save_images else None
        try:
            result = verify(inp, nova, now=now)
        except ApiError as exc:
            paths = _paths(upload)
            if exc.code == "verification_unavailable":
                store.insert_claim(
                    ClaimRecord(
                        **base, status="failed", evidence=evidence_rows(paths, inp.captured_at, public_urls)
                    )
                )
            raise
        paths = _paths(upload)

    record = ClaimRecord(
        **base,
        status="pending_review",
        verdict=result.verdict,
        score=result.score,
        summary=result.summary,
        explanation=result.explanation,
        recommended_action=result.recommended_action,
        suggested_reply=result.suggested_reply,
        evidence=evidence_rows(paths, inp.captured_at, public_urls, result.image_hashes),
        signals=to_signal_records(result),
        latency_ms=result.latency_ms,
    )
    store.insert_claim(record)
    # Đơn "đồ vật bất kỳ" luôn mở để giám khảo thử nhiều lần; không khóa ở return_review.
    if source == "live" and inp.order_id != FREE_ORDER_ID:
        store.set_order_status(inp.order_id, "return_review")
    return record


def _paths(upload) -> list[str | None]:
    if upload is None:
        return [None, None, None]
    try:
        return list(upload.result())
    except Exception as exc:  # thiếu ảnh lưu không được làm mất kết quả thẩm định
        log.warning("Không lưu được ảnh khiếu nại: %s", exc)
        return [None, None, None]


def to_signal_records(result: VerifyResult) -> list[SignalRecord]:
    return [
        SignalRecord(
            signal_id=signal.id,
            label=signal.label,
            weight=signal.weight,
            score=signal.score,
            status=signal.status,
            detail=signal.detail,
            regions=[region.model_dump() for region in signal.regions],
        )
        for signal in result.signals
    ]


def _failed_signals() -> list[Signal]:
    return [
        Signal(
            id=signal_id,
            label=LABELS[signal_id],
            weight=WEIGHTS[signal_id],
            score=0,
            status="not_applicable",
            detail="Chưa thẩm định được",
        )
        for signal_id in WEIGHTS
    ]


def to_claim(record: ClaimRecord, urls: dict[str, str] | None = None) -> Claim:
    """Bản ghi DB thành Claim. Khiếu nại `failed` vẫn đủ trường để frontend không phải xử lý null."""
    urls = urls or {}
    failed = record.status == "failed" or record.verdict is None
    signals = (
        _failed_signals()
        if failed or not record.signals
        else [
            Signal(
                id=s.signal_id,
                label=s.label,
                weight=s.weight,
                score=s.score,
                status=s.status,
                detail=s.detail,
                regions=[Region(**region) for region in s.regions],
            )
            for s in record.signals
        ]
    )
    evidence = []
    for index in range(3):
        row = record.evidence[index] if index < len(record.evidence) else {}
        path = row.get("path")
        evidence.append(
            Evidence(
                image_index=index,
                # Ảnh khiếu nại riêng tư: URL ký; ảnh demo công khai: URL lưu sẵn trong bản ghi.
                url=urls.get(path) if path else row.get("url"),
                captured_at=row.get("captured_at"),
            )
        )
    return Claim(
        claim_id=record.claim_id,
        claim_type=claim_type_of(record.description),
        order_id=record.order_id,
        buyer_id=record.buyer_id,
        buyer_name=record.buyer_name or "",
        description=record.description,
        status=record.status,
        source=record.source,
        submitted_at=iso(record.submitted_at),
        verdict="NEED_MORE_EVIDENCE" if failed else record.verdict,
        score=0 if failed else record.score or 0,
        summary=FAILED_SUMMARY if failed else record.summary or "",
        explanation=(
            "Mô hình AI không phản hồi kịp. Người mua cần lấy thử thách mới và gửi lại ảnh."
            if failed
            else record.explanation or ""
        ),
        recommended_action="REQUEST_MORE_PHOTOS" if failed else record.recommended_action or "HUMAN_REVIEW",
        suggested_reply=record.suggested_reply or "",
        signals=signals,
        evidence=evidence,
        seller_decision=record.seller_decision,
        seller_note=record.seller_note,
        decided_by=record.decided_by,
        decided_at=iso(record.decided_at) if record.decided_at else None,
    )


def claims_with_urls(store: Store, records: list[ClaimRecord]) -> list[Claim]:
    """Ký URL ảnh cho cả trang trong một lần gọi."""
    paths = [row.get("path") for record in records for row in record.evidence if row.get("path")]
    urls = store.signed_urls(paths) if paths else {}
    return [to_claim(record, urls) for record in records]
