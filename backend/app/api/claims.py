"""Khiếu nại theo docs/api-contract.md (v1.2): danh sách, chi tiết, quyết định của người bán."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.concurrency import run_in_threadpool

from app.auth.deps import CurrentUser
from app.schemas import Claim, ClaimPage, ClaimSource, ClaimStatus, DecisionRequest, DecisionResponse
from app.schemas import SellerDecision as SellerDecisionValue
from app.services.claim_access import decide, get_claim_for, list_claims_for
from app.services.orders import MAX_PAGE_SIZE
from app.storage import Store, get_store

router = APIRouter()

StoreDep = Annotated[Store, Depends(get_store)]


@router.get("/claims", response_model=ClaimPage)
async def list_claims(
    user: CurrentUser,
    store: StoreDep,
    status: ClaimStatus | None = None,
    seller_decision: SellerDecisionValue | None = None,
    order_id: Annotated[str | None, Query(max_length=40)] = None,
    source: ClaimSource | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = 20,
) -> ClaimPage:
    return await run_in_threadpool(
        lambda: list_claims_for(
            user,
            store,
            status=status,
            seller_decision=seller_decision,
            order_id=order_id,
            source=source,
            page=page,
            page_size=page_size,
        )
    )


@router.get("/claims/{claim_id}", response_model=Claim)
async def get_claim(claim_id: str, user: CurrentUser, store: StoreDep) -> Claim:
    return await run_in_threadpool(lambda: get_claim_for(user, claim_id, store))


@router.post("/claims/{claim_id}/decision", response_model=DecisionResponse)
async def decide_claim(
    claim_id: str, body: DecisionRequest, user: CurrentUser, store: StoreDep
) -> DecisionResponse:
    return await run_in_threadpool(lambda: decide(user, claim_id, body.decision, body.note, store))
