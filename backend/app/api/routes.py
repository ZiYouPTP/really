"""Endpoint thẩm định theo docs/api-contract.md (v1.2). Tiền tố /api/v1 gắn ở app/main.py.

/challenge và /verify-claim chỉ cho người mua đã đăng nhập, trên đơn của chính mình.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.ai.bedrock import NovaClient, get_nova_client
from app.ai.references import ReferenceLoader, get_reference_loader
from app.auth.deps import require_roles
from app.auth.users import DemoUser
from app.config import Settings, get_settings
from app.errors import ApiError
from app.rate_limit import challenge_limiter, client_ip, verify_limiter
from app.schemas import Challenge, ChallengeRequest, Claim, Health
from app.services.challenges import consume_challenge, create_challenge, iso
from app.services.claims import claims_with_urls, verify_and_store
from app.services.images import read_claim_images
from app.services.verification import build_input, with_issue
from app.storage import Store, get_store
from app.storage.base import StoreUnavailableError

router = APIRouter()

SettingsDep = Annotated[Settings, Depends(get_settings)]
StoreDep = Annotated[Store, Depends(get_store)]
BuyerDep = Annotated[DemoUser, Depends(require_roles("buyer"))]
NovaDep = Annotated[NovaClient, Depends(get_nova_client)]
LoaderDep = Annotated[ReferenceLoader, Depends(get_reference_loader)]


@router.get("/health", response_model=Health, responses={503: {"model": Health}})
def health(settings: SettingsDep, store: StoreDep) -> Health | JSONResponse:
    try:
        store.ping()
    except StoreUnavailableError:
        body = Health(status="error", version=settings.app_version, db="error")
        return JSONResponse(body.model_dump(), status_code=503)
    return Health(status="ok", version=settings.app_version, db="ok")


@router.post("/challenge", response_model=Challenge, status_code=201)
def create_challenge_route(
    body: ChallengeRequest, request: Request, settings: SettingsDep, store: StoreDep, user: BuyerDep
) -> Challenge:
    challenge_limiter.check(client_ip(request))
    stored = create_challenge(body.order_id, store, settings, buyer_id=user.id)
    return Challenge(
        challenge_id=stored.challenge_id,
        code=stored.code,
        gesture=stored.gesture,
        angle=stored.angle,
        expires_at=iso(stored.expires_at),
    )


@router.post("/verify-claim", response_model=Claim)
async def verify_claim(
    request: Request,
    settings: SettingsDep,
    store: StoreDep,
    user: BuyerDep,
    nova: NovaDep,
    loader: LoaderDep,
    challenge_id: Annotated[str, Form()],
    order_id: Annotated[str, Form()],
    images: Annotated[list[UploadFile], File()],
    description: Annotated[str, Form(max_length=1000)] = "",
    captured_at: Annotated[list[str] | None, Form()] = None,
    issue: Annotated[str, Form(max_length=200)] = "",
) -> Claim:
    description = with_issue(issue, description)
    verify_limiter.check(client_ip(request))
    # Kiểm tra ảnh trước để ảnh sai không làm mất thử thách.
    image_bytes = await read_claim_images(images)
    # Thư viện supabase gọi mạng đồng bộ, nên chạy trong threadpool để không chặn event loop.
    stored = await run_in_threadpool(
        lambda: consume_challenge(challenge_id, order_id, store, settings, buyer_id=user.id)
    )
    order = await run_in_threadpool(lambda: store.get_order(order_id))
    if order is None:
        raise ApiError("not_found", 404, "Không tìm thấy đơn hàng này", {"resource": "order"})
    captured = captured_at or []
    inp = await run_in_threadpool(
        lambda: build_input(stored, order, image_bytes, captured, description, loader)
    )
    # Gọi Bedrock (boto3) và Supabase đồng bộ trong threadpool. Mô hình lỗi: khiếu nại lưu `failed`,
    # trả verification_unavailable (503), đơn giữ nguyên để người mua lấy thử thách mới.
    record = await run_in_threadpool(
        lambda: verify_and_store(
            inp,
            store=store,
            nova=nova,
            settings=settings,
            buyer_id=user.id,
            buyer_name=user.name,
            challenge_id=stored.challenge_id,
            source="live",
        )
    )
    return (await run_in_threadpool(lambda: claims_with_urls(store, [record])))[0]
