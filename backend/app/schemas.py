"""Kiểu dữ liệu theo docs/api-contract.md (v1.1)."""

from typing import Literal

from pydantic import BaseModel, Field

Verdict = Literal["TRUSTED", "NEED_MORE_EVIDENCE", "SUSPECTED_FAKE"]
RecommendedAction = Literal["REFUND", "REQUEST_MORE_PHOTOS", "HUMAN_REVIEW"]
SignalId = Literal["challenge", "product_match", "angle_consistency", "damage_plausibility", "forensics"]
SignalStatus = Literal["pass", "warn", "fail", "not_applicable"]


class Health(BaseModel):
    status: Literal["ok"]
    version: str
    db: Literal["ok", "error", "skipped"]


class ChallengeRequest(BaseModel):
    order_id: str = Field(min_length=1, max_length=40)


class Challenge(BaseModel):
    challenge_id: str
    code: str
    gesture: str
    angle: str
    expires_at: str


class Region(BaseModel):
    image_index: int = Field(ge=0)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(ge=0, le=1)
    h: float = Field(ge=0, le=1)
    note: str


class Signal(BaseModel):
    id: SignalId
    label: str
    weight: float
    score: int = Field(ge=0, le=100)
    status: SignalStatus
    detail: str
    regions: list[Region] | None = None


class ClaimResult(BaseModel):
    claim_id: str
    verdict: Verdict
    score: int = Field(ge=0, le=100)
    summary: str
    explanation: str
    recommended_action: RecommendedAction
    suggested_reply: str
    images: list[str]
    signals: list[Signal]
