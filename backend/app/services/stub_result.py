"""Kết quả thẩm định giả cho BE-02. AI-02 thay bằng lời gọi mô hình thật."""

import secrets

from app.schemas import ClaimResult, Region, Signal
from app.services.challenges import StoredChallenge

WEIGHTS = {
    "challenge": 40,
    "product_match": 25,
    "angle_consistency": 15,
    "damage_plausibility": 10,
    "forensics": 10,
}

LABELS = {
    "challenge": "Đúng thử thách",
    "product_match": "Khớp sản phẩm gốc",
    "angle_consistency": "Nhất quán giữa các góc",
    "damage_plausibility": "Vết hỏng hợp lý",
    "forensics": "Pháp y ảnh",
}


def status_of(score: int) -> str:
    return "pass" if score >= 75 else "warn" if score >= 40 else "fail"


def weighted_score(signals: list[Signal]) -> int:
    total_weight = sum(signal.weight for signal in signals)
    if total_weight == 0:
        return 0
    return round(sum(signal.weight * signal.score for signal in signals) / total_weight)


def stub_claim_result(challenge: StoredChallenge) -> ClaimResult:
    free_object = challenge.order_id == "DH-FREE"
    scores = {
        "challenge": 92,
        "product_match": 88,
        "angle_consistency": 85,
        "damage_plausibility": 80,
        "forensics": 78,
    }
    details = {
        "challenge": (
            f'Bản stub: giả định thấy mã {challenge.code} và đúng yêu cầu "{challenge.gesture.lower()}"'
        ),
        "product_match": "Bản stub: giả định khớp ảnh gốc của shop",
        "angle_consistency": "Bản stub: giả định hai ảnh cho thấy cùng một chỗ hỏng",
        "damage_plausibility": "Bản stub: giả định vết hỏng hợp lý",
        "forensics": "Bản stub: chưa chạy pháp y ảnh",
    }

    signals: list[Signal] = []
    for signal_id, weight in WEIGHTS.items():
        if free_object and signal_id == "product_match":
            signals.append(
                Signal(
                    id="product_match",
                    label=LABELS["product_match"],
                    weight=0,
                    score=0,
                    status="not_applicable",
                    detail="Không áp dụng cho đồ vật bất kỳ",
                )
            )
            continue
        score = scores[signal_id]
        regions = (
            [Region(image_index=0, x=0.1, y=0.6, w=0.3, h=0.2, note=f"Mã {challenge.code} trên giấy")]
            if signal_id == "challenge"
            else None
        )
        signals.append(
            Signal(
                id=signal_id,
                label=LABELS[signal_id],
                weight=weight,
                score=score,
                status=status_of(score),
                detail=details[signal_id],
                regions=regions,
            )
        )

    if free_object:
        remaining = sum(signal.weight for signal in signals)
        for signal in signals:
            signal.weight = round(signal.weight * 100 / remaining, 1)

    return ClaimResult(
        claim_id=f"clm_{secrets.token_hex(4)}",
        verdict="TRUSTED",
        score=weighted_score(signals),
        summary="Bản stub: chưa chạy AI, kết quả luôn là Đáng tin",
        explanation=(
            "Đây là kết quả mẫu của backend BE-02 để frontend ghép nối. Pipeline AI thật có từ AI-02."
        ),
        recommended_action="REFUND",
        suggested_reply="Chào bạn, shop đã nhận ảnh và sẽ phản hồi sớm.",
        images=[],
        signals=signals,
    )
