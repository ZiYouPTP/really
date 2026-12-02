"""Ca demo cho trang /thu-ngay và endpoint cho script đánh giá (hợp đồng v1.2, mục 5)."""

import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Header, Request, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.ai.bedrock import NovaClient, get_nova_client
from app.ai.pipeline import VerifyInput, claim_type_of
from app.ai.prompts import GESTURE_KEYS
from app.ai.references import ReferenceLoader, get_reference_loader
from app.config import Settings, get_settings
from app.errors import ApiError
from app.rate_limit import client_ip, verify_limiter
from app.schemas import Claim, DemoCase, EvalClaim
from app.services.challenges import ANGLES
from app.services.claims import claims_with_urls, verify_and_store
from app.services.images import read_claim_images
from app.services.verification import FREE_ORDER_ID, with_issue
from app.storage import Store, get_store

router = APIRouter()

SettingsDep = Annotated[Settings, Depends(get_settings)]
StoreDep = Annotated[Store, Depends(get_store)]
NovaDep = Annotated[NovaClient, Depends(get_nova_client)]
LoaderDep = Annotated[ReferenceLoader, Depends(get_reference_loader)]

DEMO_BUCKET = "product-images"
# Khiếu nại demo, eval không gắn với người mua thật để không lẫn vào danh sách của người mua demo.
GUEST_ID, GUEST_NAME = "usr_guest", "Khách dùng thử"
EVAL_ID, EVAL_NAME = "usr_eval", "Script đánh giá"


def _order_or_404(store: Store, order_id: str):
    order = store.get_order(order_id)
    if order is None:
        raise ApiError("not_found", 404, "Không tìm thấy đơn hàng này", {"resource": "order"})
    return order


@router.get("/demo-cases", response_model=list[DemoCase])
async def list_demo_cases(store: StoreDep) -> list[DemoCase]:
    cases = await run_in_threadpool(store.list_demo_cases)
    return [
        DemoCase(
            case_id=case.case_id,
            title=case.title,
            description=case.description,
            order_id=case.order_id,
            thumbnail_url=store.public_url(DEMO_BUCKET, case.thumbnail_path) if case.thumbnail_path else None,
        )
        for case in cases
    ]


@router.post("/demo/{case_id}/verify", response_model=Claim)
async def verify_demo_case(
    case_id: str,
    request: Request,
    settings: SettingsDep,
    store: StoreDep,
    nova: NovaDep,
    loader: LoaderDep,
) -> Claim:
    """Chạy ca demo qua đúng pipeline thật; lưu khiếu nại source=demo, không đổi trạng thái đơn."""
    verify_limiter.check(client_ip(request))

    def run() -> Claim:
        case = store.get_demo_case(case_id)
        if case is None:
            raise ApiError("not_found", 404, "Không tìm thấy ca demo này", {"resource": "demo_case"})
        order = _order_or_404(store, case.order_id)
        images = store.download_images(DEMO_BUCKET, case.image_paths)
        applicable = order.id != FREE_ORDER_ID
        inp = VerifyInput(
            order_id=order.id,
            product=order.product,
            category=order.category,
            # Tiêu đề ca ("Áo sai màu") đóng vai lý do hoàn người mua chọn.
            description=with_issue(case.title, case.description),
            variant=order.variant or "",
            claim_type=claim_type_of(f"{case.title} {case.description}"),
            code=case.code,
            gesture=case.gesture,
            angle=case.angle,
            issued_at=None,
            images=images,
            listing_images=loader(order.image_urls) if applicable else [],
            product_applicable=applicable,
            check_capture_time=False,  # ảnh demo chụp sẵn
        )
        record = verify_and_store(
            inp,
            store=store,
            nova=nova,
            settings=settings,
            buyer_id=GUEST_ID,
            buyer_name=GUEST_NAME,
            challenge_id=None,
            source="demo",
            save_images=False,
            public_urls=[store.public_url(DEMO_BUCKET, path) for path in case.image_paths],
        )
        return claims_with_urls(store, [record])[0]

    return await run_in_threadpool(run)


def require_admin_key(settings: SettingsDep, x_admin_key: Annotated[str | None, Header()] = None) -> None:
    # Chưa đặt ADMIN_KEY thì endpoint luôn đóng.
    if not settings.admin_key or not x_admin_key or not hmac.compare_digest(x_admin_key, settings.admin_key):
        raise ApiError("unauthorized", 401, "Sai hoặc thiếu X-Admin-Key")


@router.post("/eval/verify", response_model=EvalClaim, dependencies=[Depends(require_admin_key)])
async def verify_eval_case(
    settings: SettingsDep,
    store: StoreDep,
    nova: NovaDep,
    loader: LoaderDep,
    order_id: Annotated[str, Form()],
    code: Annotated[str, Form()],
    gesture: Annotated[str, Form()],
    angle: Annotated[str, Form()],
    images: Annotated[list[UploadFile], File()],
    description: Annotated[str, Form(max_length=1000)] = "",
    issue: Annotated[str, Form(max_length=200)] = "",
) -> EvalClaim:
    """Bỏ qua hạn và quy tắc dùng một lần; không giới hạn theo IP nhưng tính vào trần mỗi ngày."""
    if not (len(code) == 3 and code.isdigit()) or gesture not in GESTURE_KEYS or angle not in ANGLES:
        raise ApiError(
            "invalid_request", 400, "Mã phải gồm 3 chữ số, cử chỉ và góc phải thuộc danh sách của backend"
        )
    image_bytes = await read_claim_images(images)

    def run() -> EvalClaim:
        order = _order_or_404(store, order_id)
        applicable = order.id != FREE_ORDER_ID
        inp = VerifyInput(
            order_id=order.id,
            product=order.product,
            category=order.category,
            description=with_issue(issue, description),
            variant=order.variant or "",
            claim_type=claim_type_of(with_issue(issue, description)),
            code=code,
            gesture=gesture,
            angle=angle,
            issued_at=None,
            images=image_bytes,
            listing_images=loader(order.image_urls) if applicable else [],
            product_applicable=applicable,
            check_capture_time=False,
        )
        record = verify_and_store(
            inp,
            store=store,
            nova=nova,
            settings=settings,
            buyer_id=EVAL_ID,
            buyer_name=EVAL_NAME,
            challenge_id=None,
            source="eval",
            save_images=False,
        )
        claim = claims_with_urls(store, [record])[0]
        return EvalClaim(**claim.model_dump(), latency_ms=record.latency_ms or 0)

    return await run_in_threadpool(run)
