from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.config import Settings, get_settings
from app.schemas import Challenge, ChallengeRequest, ClaimResult, Health
from app.services.challenges import challenge_store, iso
from app.services.images import read_images
from app.services.stub_result import stub_claim_result

router = APIRouter()

SettingsDep = Annotated[Settings, Depends(get_settings)]


@router.get("/health", response_model=Health)
def health(settings: SettingsDep) -> Health:
    # BE-03 thêm truy vấn DB; trước đó trả "skipped".
    return Health(status="ok", version=settings.app_version, db="skipped")


@router.post("/challenge", response_model=Challenge)
def create_challenge(body: ChallengeRequest, settings: SettingsDep) -> Challenge:
    stored = challenge_store.create(body.order_id, settings)
    return Challenge(
        challenge_id=stored.challenge_id,
        code=stored.code,
        gesture=stored.gesture,
        angle=stored.angle,
        expires_at=iso(stored.expires_at),
    )


@router.post("/verify-claim", response_model=ClaimResult, response_model_exclude_none=True)
async def verify_claim(
    settings: SettingsDep,
    challenge_id: Annotated[str, Form()],
    order_id: Annotated[str, Form()],
    images: Annotated[list[UploadFile], File()],
    description: Annotated[str, Form(max_length=500)] = "",
    captured_at: Annotated[list[str] | None, Form()] = None,
) -> ClaimResult:
    await read_images(images)
    stored = challenge_store.consume(challenge_id, order_id, settings)
    return stub_claim_result(stored)
