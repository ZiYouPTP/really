"""5 tín hiệu, trọng số cố định 40/25/15/10/10, kết luận theo ngưỡng và quy tắc an toàn.

Hai lần gọi Nova chạy song song (bằng chứng: thử thách, góc, vết hỏng; sản phẩm: so với ảnh shop) để
mỗi lần thẩm định nằm trong khoảng 15 giây. Pháp y ảnh không dùng mô hình (app/ai/forensics.py).

Quy tắc an toàn, áp sau ngưỡng điểm (không quy tắc nào nâng lên TRUSTED):
1. Thử thách chưa đạt (thiếu mã đúng hoặc sai cử chỉ) thì không được TRUSTED.
2. Pháp y có dấu hiệu mạnh (ảnh có từ trước lúc cấp thử thách, siêu dữ liệu AI, ảnh lấy lại của shop)
   thì SUSPECTED_FAKE.
3. Không thấy chút bằng chứng thử thách nào trong ảnh nét (không mã, không cử chỉ yêu cầu) và có thêm
   dấu hiệu giả (sản phẩm hoặc vết hỏng ở mức fail) thì SUSPECTED_FAKE.
4. Ảnh mờ hoặc tối mà không có dấu hiệu pháp y mạnh thì không kết luận gian lận, chỉ NEED_MORE_EVIDENCE
   (yêu cầu chụp lại): ảnh xấu không phải bằng chứng gian lận.
5. Không thấy vết hỏng thì không được TRUSTED: hoàn tiền phải dựa trên vết hỏng nhìn thấy được.
6. Ảnh chụp lại từ màn hình thì SUSPECTED_FAKE: người mua phải chụp món đồ thật, không chụp ảnh của ảnh.
"""

import logging
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from app.ai import prompts
from app.ai.bedrock import ModelImage, NovaClient
from app.ai.forensics import ForensicsResult, analyze
from app.errors import ApiError
from app.schemas import Region, Signal

log = logging.getLogger(__name__)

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
TRUSTED_MIN = 75
SCREEN_PHOTO_MIN = 70
# Khớp sản phẩm từ mức này trở xuống: món đồ trong ảnh khác hẳn sản phẩm đã đặt.
PRODUCT_MISMATCH_MAX = 20
NEED_MORE_MIN = 40
GESTURE_NAMES = {key: name for name, key in prompts.GESTURE_KEYS.items()}
ANGLE_NAMES = {key: name for name, key in prompts.ANGLE_KEYS.items()}


@dataclass
class VerifyInput:
    order_id: str
    product: str
    category: str
    description: str
    code: str
    gesture: str
    angle: str
    issued_at: datetime | None
    images: list[bytes]  # đúng 3 ảnh: [0] cận vết hỏng, [1] cử chỉ, [2] mã + góc
    captured_at: list[str | None] = field(default_factory=list)
    listing_images: list[bytes] = field(default_factory=list)
    product_applicable: bool = True  # False cho DH-FREE (đồ vật bất kỳ)
    check_capture_time: bool = True  # False khi chạy đánh giá với ảnh chụp sẵn
    previous_hashes: list[int] = field(default_factory=list)  # dHash ảnh của các khiếu nại gần đây
    variant: str = ""  # phân loại đã đặt (màu, size), để đối chiếu khi khiếu nại giao sai
    claim_type: str = "damaged"  # damaged | wrong_item, xem claim_type_of


@dataclass
class VerifyResult:
    signals: list[Signal]
    score: int
    verdict: str
    recommended_action: str
    summary: str
    explanation: str
    suggested_reply: str
    safety_notes: list[str]
    latency_ms: int = 0
    image_hashes: list[int] = field(default_factory=list)


def status_of(score: int) -> str:
    return "pass" if score >= 75 else "warn" if score >= 40 else "fail"


def clamp(value: Any, default: int = 0) -> int:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    if number != number:  # NaN
        return default
    return int(round(min(max(number, 0), 100)))


# Khiếu nại giao sai (không phải hỏng): nhận ra từ lý do hoàn hoặc mô tả của người mua.
WRONG_ITEM_WORDS = (
    "sai màu",
    "sai mẫu",
    "sai kích thước",
    "sai size",
    "sai sản phẩm",
    "giao nhầm",
    "thiếu phụ kiện",
    "thiếu số lượng",
)
LABELS_WRONG_ITEM = {
    "product_match": "Đúng sai khác đã khai",
    "damage_plausibility": "Ảnh rõ phần sai khác",
}


def claim_type_of(text: str) -> str:
    folded = text.casefold()
    return "wrong_item" if any(word in folded for word in WRONG_ITEM_WORDS) else "damaged"


# Loại hỏng mô hình trả về -> tên tiếng Việt, và từ khóa nhận ra trong lý do hoặc mô tả của người mua.
DAMAGE_NAMES = {
    "crack": "vết nứt",
    "chip": "vết mẻ",
    "broken": "vỡ",
    "tear": "rách",
    "stain": "bẩn, ố",
    "wilted": "héo, úa",
    "dent": "móp, méo",
    "other": "hỏng khác",
}
DAMAGE_WORDS = {
    "crack": ("nứt",),
    "chip": ("mẻ", "sứt"),
    "broken": ("vỡ", "gãy", "bể"),
    "tear": ("rách", "thủng", "lỗi may"),
    "stain": ("bẩn", "ố", "dơ"),
    "wilted": ("héo", "úa", "dập", "rụng"),
    "dent": ("móp", "méo", "bẹp"),
}
# Nhóm loại hỏng dễ lẫn nhau: lệch trong nhóm chỉ trừ nhẹ.
RELATED_DAMAGE = ({"crack", "chip", "broken"}, {"tear", "dent"}, {"wilted", "stain"})

# Số ngón duỗi (tính cả ngón cái) đặc trưng cho từng cử chỉ; ngón cái và dấu OK dễ lẫn nên không dùng.
# Xòe bàn tay nhận cả 4 ngón: ngón cái hay bị che hoặc không được đếm khi tay giơ nghiêng.
FINGERS_OF = {"v_sign": {2}, "open_palm": {4, 5}, "fist": {0}}
IMAGE2_GESTURES = {"v_sign", "open_palm"}


def finger_count(value: Any) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if 0 <= number <= 5 else None


def digits(value: Any) -> str | None:
    if value is None:
        return None
    text = "".join(ch for ch in str(value) if ch.isdigit())
    return text if len(text) == 3 else None


def choice(value: Any, allowed: set[str], default: str) -> str:
    return value if isinstance(value, str) and value in allowed else default


def box(value: Any, image_index: int, note: str) -> list[Region]:
    if not isinstance(value, list | tuple) or len(value) != 4:
        return []
    try:
        x, y, w, h = (float(v) for v in value)
    except (TypeError, ValueError):
        return []
    if not all(0 <= v <= 1 for v in (x, y, w, h)) or w <= 0 or h <= 0 or x + w > 1.01 or y + h > 1.01:
        return []
    return [Region(image_index=image_index, x=x, y=y, w=min(w, 1 - x), h=min(h, 1 - y), note=note)]


@dataclass
class Evidence:
    """Quan sát của mô hình sau khi kiểm tra schema."""

    quality: str
    code_image2: str | None
    code_other: str | None
    gesture: str
    gesture_other: str  # cử chỉ thấy ở ảnh [2] (người mua thường giữ tay trong cả hai ảnh)
    fingers: tuple[int | None, int | None]  # số ngón đang duỗi ở ảnh [1], [2]
    angle: str
    same_item: int
    same_session: int
    damage_visible: bool
    damage_type: str
    item_visible: int
    damage_plausibility: int
    editing_signs: int
    screen_photo: int
    code_box: Any
    damage_box: Any
    instruction_text: bool
    # Lần hỏi riêng chỉ với ảnh [1] (GESTURE_PROMPT); "none" và None khi lần hỏi đó lỗi.
    gesture_focus: str = "none"
    fingers_focus: int | None = None

    def add_focused_gesture(self, data: dict[str, Any] | None) -> None:
        if not data:
            return
        self.gesture_focus = choice(data.get("gesture"), {*GESTURE_NAMES, "other", "none"}, "none")
        self.fingers_focus = finger_count(data.get("extended_fingers"))

    def image1_gesture(self) -> str:
        """Cử chỉ ở ảnh [1]: ưu tiên lần hỏi riêng."""
        return self.gesture_focus if self.gesture_focus in GESTURE_NAMES else self.gesture

    def shows_gesture(self, expected: str | None, image1_only: bool = False) -> bool:
        if expected is None:
            return False
        names = {self.gesture, self.gesture_focus}
        counts = {self.fingers[0], self.fingers_focus}
        # Ảnh [2] chỉ tính với cử chỉ không thể lẫn với bàn tay đang cầm thẻ mã (cầm thẻ hay bị đọc thành
        # ngón cái, nắm tay hoặc dấu OK).
        if not image1_only and expected in IMAGE2_GESTURES:
            names.add(self.gesture_other)
            counts.add(self.fingers[1])
        return expected in names or bool(FINGERS_OF.get(expected, set()) & counts)

    @classmethod
    def parse(cls, data: dict[str, Any]) -> "Evidence":
        return cls(
            quality=choice(data.get("image_quality"), {"ok", "blurry", "too_dark"}, "ok"),
            code_image2=digits(data.get("code_image2")),
            code_other=digits(data.get("code_other")),
            gesture=choice(data.get("gesture_image1"), {*GESTURE_NAMES, "other", "none"}, "none"),
            gesture_other=choice(data.get("gesture_image2"), {*GESTURE_NAMES, "other", "none"}, "none"),
            fingers=(finger_count(data.get("fingers_image1")), finger_count(data.get("fingers_image2"))),
            angle=choice(data.get("angle_image2"), {*ANGLE_NAMES, "unclear"}, "unclear"),
            same_item=clamp(data.get("same_item_all_images")),
            same_session=clamp(data.get("same_session")),
            damage_visible=data.get("damage_visible") is True,
            item_visible=clamp(data.get("item_clearly_visible"), default=50),
            damage_type=choice(data.get("damage_type"), set(DAMAGE_NAMES) | {"none"}, "other"),
            damage_plausibility=clamp(data.get("damage_plausibility")),
            editing_signs=clamp(data.get("editing_signs"), default=50),
            screen_photo=clamp(data.get("screen_photo")),
            code_box=data.get("code_box"),
            damage_box=data.get("damage_box"),
            instruction_text=data.get("instruction_text_seen") is True,
        )


def challenge_signal(ev: Evidence, inp: VerifyInput) -> tuple[Signal, bool, bool]:
    """Trả (tín hiệu, đạt thử thách, có chút bằng chứng thử thách nào không)."""
    expected_gesture = prompts.GESTURE_KEYS.get(inp.gesture)
    expected_angle = prompts.ANGLE_KEYS.get(inp.angle)
    code_ok = ev.code_image2 == inp.code
    code_elsewhere = not code_ok and ev.code_other == inp.code
    # Mô hình hay gọi sai tên cử chỉ khi tay xoay ngang nhưng đếm ngón khá đúng; số ngón chỉ dùng để
    # chấp nhận thêm với cử chỉ có số ngón riêng biệt, không dùng để trừ điểm.
    gesture_ok = ev.shows_gesture(expected_gesture)
    angle_ok = expected_angle is not None and ev.angle == expected_angle

    score = (60 if code_ok else 35 if code_elsewhere else 0) + (25 if gesture_ok else 0)
    # Góc chỉ có nghĩa khi ảnh [2] đúng là ảnh có mã của thử thách.
    score += 15 if angle_ok and (code_ok or code_elsewhere) else 0
    passed = (code_ok or code_elsewhere) and gesture_ok
    if not passed:
        score = min(score, 50)  # thiếu mã hoặc sai cử chỉ thì thử thách chưa đạt

    parts = []
    if code_ok:
        parts.append(f"Thấy mã {inp.code} ở ảnh mã")
    elif code_elsewhere:
        parts.append(f"Thấy mã {inp.code} nhưng không ở ảnh mã")
    elif ev.code_image2 or ev.code_other:
        parts.append(f"Mã đọc được là {ev.code_image2 or ev.code_other}, không khớp mã {inp.code}")
    else:
        parts.append(f"Không đọc được mã {inp.code}")
    if gesture_ok:
        parts.append(f'đúng cử chỉ "{inp.gesture.lower()}"')
    elif ev.image1_gesture() in GESTURE_NAMES:
        seen = GESTURE_NAMES[ev.image1_gesture()].lower()
        parts.append(f'cử chỉ là "{seen}", không phải "{inp.gesture.lower()}"')
    else:
        parts.append(f'không thấy cử chỉ "{inp.gesture.lower()}"')
    parts.append("đúng góc chụp" if angle_ok else "chưa đúng góc chụp yêu cầu")

    signal = Signal(
        id="challenge",
        label=LABELS["challenge"],
        weight=WEIGHTS["challenge"],
        score=score,
        status=status_of(score),
        detail=", ".join(parts),
        regions=box(ev.code_box, 2, f"Mã {ev.code_image2} trên giấy") if ev.code_image2 else [],
    )
    any_evidence = code_ok or code_elsewhere or gesture_ok
    return signal, passed, any_evidence


def product_signal(data: dict[str, Any] | None, inp: VerifyInput) -> Signal:
    if not inp.product_applicable or data is None:
        return Signal(
            id="product_match",
            label=LABELS["product_match"],
            weight=0,
            score=0,
            status="not_applicable",
            detail="Không áp dụng cho đồ vật bất kỳ"
            if not inp.product_applicable
            else "Shop chưa có ảnh gốc",
        )
    if inp.claim_type == "wrong_item":
        score = clamp(data.get("claimed_difference_shown"))
        detail = (
            "Ảnh cho thấy đúng sai khác đã khai so với hàng đã đặt"
            if score >= 75
            else "Sai khác đã khai chưa thấy rõ trong ảnh"
            if score >= 40
            else "Hàng trong ảnh giống hàng đã đặt, không thấy sai khác đã khai"
        )
        return Signal(
            id="product_match",
            label=LABELS_WRONG_ITEM["product_match"],
            weight=WEIGHTS["product_match"],
            score=score,
            status=status_of(score),
            detail=detail,
        )
    score = clamp(data.get("same_product"))
    detail = (
        "Khớp mẫu sản phẩm trong ảnh shop đăng bán"
        if score >= 75
        else "Chỉ khớp một phần với ảnh shop đăng bán"
        if score >= 40
        else "Không giống sản phẩm trong ảnh shop đăng bán"
    )
    return Signal(
        id="product_match",
        label=LABELS["product_match"],
        weight=WEIGHTS["product_match"],
        score=score,
        status=status_of(score),
        detail=detail,
    )


def angle_signal(ev: Evidence) -> Signal:
    score = round((ev.same_item + ev.same_session) / 2)
    detail = (
        "Ba ảnh cho thấy cùng một món đồ, cùng một lần chụp"
        if score >= 75
        else "Ba ảnh chưa thật thống nhất về món đồ hoặc nơi chụp"
        if score >= 40
        else "Ba ảnh không giống cùng một món đồ hoặc cùng một lần chụp"
    )
    return Signal(
        id="angle_consistency",
        label=LABELS["angle_consistency"],
        weight=WEIGHTS["angle_consistency"],
        score=score,
        status=status_of(score),
        detail=detail,
    )


def claimed_damage(description: str) -> set[str]:
    """Loại hỏng người mua nêu trong lý do hoặc mô tả (chữ thường, có dấu)."""
    text = description.casefold()
    return {kind for kind, words in DAMAGE_WORDS.items() if any(word in text for word in words)}


def wrong_item_evidence_signal(ev: Evidence) -> Signal:
    """Khiếu nại giao sai: không cần vết hỏng, cần ảnh thấy rõ món hàng để shop đối chiếu."""
    score = round(0.6 * ev.item_visible + 0.4 * (100 - ev.editing_signs))
    detail = (
        "Ảnh thấy rõ món hàng nhận được để đối chiếu"
        if score >= 75
        else "Ảnh chưa thấy rõ món hàng nhận được"
    )
    if ev.editing_signs >= 60:
        detail = "Ảnh có dấu hiệu được tạo hoặc sửa bằng phần mềm"
    return Signal(
        id="damage_plausibility",
        label=LABELS_WRONG_ITEM["damage_plausibility"],
        weight=WEIGHTS["damage_plausibility"],
        score=score,
        status=status_of(score),
        detail=detail,
    )


def damage_signal(ev: Evidence, inp: VerifyInput | None = None) -> Signal:
    if inp is not None and inp.claim_type == "wrong_item":
        return wrong_item_evidence_signal(ev)
    score = round(0.6 * ev.damage_plausibility + 0.4 * (100 - ev.editing_signs))
    if not ev.damage_visible:
        score = min(score, 30)
    claimed = claimed_damage(inp.description) if inp else set()
    seen = ev.damage_type
    mismatch = ""
    if ev.damage_visible and claimed and seen in DAMAGE_NAMES and seen != "other" and seen not in claimed:
        related = any(seen in group and claimed & group for group in RELATED_DAMAGE)
        score = max(0, score - (10 if related else 30))
        said = ", ".join(DAMAGE_NAMES[kind] for kind in sorted(claimed))
        mismatch = f"Người mua báo {said} nhưng ảnh cho thấy {DAMAGE_NAMES[seen]}"
    if not ev.damage_visible:
        detail = "Không thấy rõ vết hỏng trong ảnh cận"
    elif mismatch:
        detail = mismatch
    elif ev.editing_signs >= 60:
        detail = "Vết hỏng có dấu hiệu được tạo hoặc sửa bằng phần mềm"
    elif score >= 75:
        detail = "Vết hỏng hợp lý với chất liệu và trùng vị trí giữa các ảnh"
    else:
        detail = "Vết hỏng chưa thật hợp lý hoặc khác nhau giữa các ảnh"
    return Signal(
        id="damage_plausibility",
        label=LABELS["damage_plausibility"],
        weight=WEIGHTS["damage_plausibility"],
        score=score,
        status=status_of(score),
        detail=detail,
        regions=box(ev.damage_box, 0, "Vết hỏng") if ev.damage_visible else [],
    )


def forensics_signal(result: ForensicsResult) -> Signal:
    return Signal(
        id="forensics",
        label=LABELS["forensics"],
        weight=WEIGHTS["forensics"],
        score=result.score,
        status=status_of(result.score),
        detail=result.detail(),
    )


def weighted(signals: list[Signal]) -> int:
    total = sum(signal.weight for signal in signals)
    return round(sum(signal.weight * signal.score for signal in signals) / total) if total else 0


def redistribute(signals: list[Signal]) -> None:
    """Đồ vật bất kỳ: chia lại 25 điểm của product_match cho các tín hiệu còn lại (tổng vẫn 100)."""
    remaining = sum(signal.weight for signal in signals)
    if remaining and remaining != 100:
        for signal in signals:
            signal.weight = round(signal.weight * 100 / remaining, 1)


def texts(
    verdict: str, signals: list[Signal], notes: list[str], claim_type: str = "damaged"
) -> tuple[str, str, str, str]:
    weak = [s.label.lower() for s in signals if s.status in ("fail", "warn")]
    if verdict == "TRUSTED" and claim_type == "wrong_item":
        # Ảnh thật chỉ chứng minh người mua chụp đúng phiên, không chứng minh shop giao sai: shop quyết định.
        return (
            "HUMAN_REVIEW",
            "Ảnh thật, cần shop đối chiếu sản phẩm đã giao",
            "Ba ảnh được chụp trong lần thử thách này và cho thấy sai khác người mua khai. Khiếu nại giao "
            "sai không hoàn tiền tự động: shop đối chiếu với hàng đã đóng gói trước khi quyết định.",
            "Chào bạn, shop đã nhận ảnh và đang đối chiếu với đơn hàng, sẽ phản hồi bạn sớm.",
        )
    if verdict == "TRUSTED":
        return (
            "REFUND",
            "Ảnh đáp ứng đúng thử thách và khớp sản phẩm gốc",
            "Ba ảnh được chụp trong lần thử thách này, đúng mã, cử chỉ và góc yêu cầu; vết hỏng hợp lý.",
            "Chào bạn, shop đã xem ảnh và xác nhận sản phẩm bị hỏng. Shop sẽ hoàn tiền cho bạn sớm.",
        )
    reason = "; ".join(notes) if notes else (f"Cần xem lại: {', '.join(weak)}" if weak else "")
    if verdict == "NEED_MORE_EVIDENCE":
        return (
            "REQUEST_MORE_PHOTOS",
            "Ảnh chưa đủ rõ để kết luận",
            (reason or "Một số tín hiệu chưa đạt") + ". Nên yêu cầu người mua chụp lại theo thử thách mới.",
            "Chào bạn, ảnh chưa đủ rõ để shop xác nhận. Bạn vui lòng chụp lại theo hướng dẫn mới giúp shop.",
        )
    return (
        "HUMAN_REVIEW",
        "Ảnh có dấu hiệu không đáng tin",
        (reason or "Nhiều tín hiệu không đạt") + ". Nên chuyển nhân viên kiểm tra trước khi hoàn tiền.",
        "Chào bạn, shop cần kiểm tra thêm khiếu nại này và sẽ phản hồi bạn sớm.",
    )


def decide(
    signals: list[Signal],
    challenge_passed: bool,
    challenge_evidence: bool,
    forensics: ForensicsResult,
    ev: Evidence,
    claim_type: str = "damaged",
) -> tuple[int, str, list[str]]:
    score = weighted(signals)
    verdict = (
        "TRUSTED"
        if score >= TRUSTED_MIN
        else "NEED_MORE_EVIDENCE"
        if score >= NEED_MORE_MIN
        else "SUSPECTED_FAKE"
    )
    notes: list[str] = []
    by_id = {signal.id: signal for signal in signals}

    if verdict == "TRUSTED" and not challenge_passed:
        verdict = "NEED_MORE_EVIDENCE"
        notes.append("Thử thách chưa đạt nên chưa thể kết luận đáng tin")
    if forensics.strong and verdict != "SUSPECTED_FAKE":
        verdict = "SUSPECTED_FAKE"
        notes.append(forensics.detail())
    product = by_id["product_match"]
    other_fail = product.status == "fail" or by_id["damage_plausibility"].status == "fail"
    # Đọc được một mã nhưng không khớp, cử chỉ cũng không khớp: ảnh của một lần chụp khác (ảnh cũ, ảnh sửa).
    foreign_code = None if challenge_evidence else (ev.code_image2 or ev.code_other)
    if not challenge_evidence and ev.quality == "ok" and verdict != "SUSPECTED_FAKE":
        if other_fail:
            verdict = "SUSPECTED_FAKE"
            notes.append("Không thấy mã và cử chỉ của thử thách, kèm dấu hiệu ảnh không khớp")
        elif foreign_code:
            verdict = "SUSPECTED_FAKE"
            notes.append(
                f"Ảnh có thẻ mã {foreign_code} và cử chỉ của một lần chụp khác, không phải thử thách vừa cấp"
            )
    if (
        verdict != "SUSPECTED_FAKE"
        and not challenge_passed
        and ev.quality == "ok"
        and claim_type == "damaged"
        and product.status != "not_applicable"
        and product.score <= PRODUCT_MISMATCH_MAX
    ):
        verdict = "SUSPECTED_FAKE"
        notes.append("Món đồ trong ảnh khác hẳn sản phẩm đã đặt và ảnh chưa đáp ứng thử thách")
    if ev.quality != "ok" and not forensics.strong and verdict == "SUSPECTED_FAKE":
        verdict = "NEED_MORE_EVIDENCE"
        notes.append("Ảnh mờ hoặc thiếu sáng nên cần chụp lại")
    if ev.screen_photo >= SCREEN_PHOTO_MIN and verdict != "SUSPECTED_FAKE":
        verdict = "SUSPECTED_FAKE"
        notes.append("Ảnh có vẻ được chụp lại từ màn hình")
    if verdict == "TRUSTED" and claim_type == "damaged" and not ev.damage_visible:
        verdict = "NEED_MORE_EVIDENCE"
        notes.append("Chưa thấy rõ vết hỏng: chụp cận chỗ hỏng và nghiêng đèn để vết nứt hiện rõ")
    if verdict == "TRUSTED" and claim_type == "wrong_item" and by_id["product_match"].status == "fail":
        # Ảnh thật nhưng hàng giống hàng đã đặt: không có gì để shop đối chiếu.
        verdict = "NEED_MORE_EVIDENCE"
        notes.append("Hàng trong ảnh giống hàng đã đặt, chưa thấy sai khác người mua khai")
    return score, verdict, notes


def focused_gesture(job: Future) -> dict[str, Any] | None:
    """Kết quả lần hỏi riêng về cử chỉ; lỗi thì bỏ qua và dùng cử chỉ trong lần hỏi chính."""
    try:
        return job.result().data
    except ApiError as exc:
        log.warning("Không hỏi riêng được cử chỉ: %s", exc.code)
        return None


def evidence_images(images: list[bytes]) -> list[ModelImage]:
    labels = ("Image 0 (damage close-up):", "Image 1 (gesture):", "Image 2 (code card and angle):")
    return [ModelImage(data, label) for data, label in zip(images, labels, strict=True)]


def verify(
    inp: VerifyInput,
    nova: NovaClient,
    *,
    now: datetime,
    clock: Callable[[], float] | None = None,
) -> VerifyResult:
    import time

    clock = clock or time.monotonic
    started = clock()
    evidence_prompt = prompts.EVIDENCE_PROMPT.format(
        category_hint=prompts.CATEGORY_HINTS.get(inp.category, "household item"),
        description=inp.description.replace('"', "'")[:500],
        claim_note=prompts.CLAIM_NOTE if inp.description.strip() else "",
    )
    use_product = inp.product_applicable and bool(inp.listing_images)

    with ThreadPoolExecutor(max_workers=3) as pool:
        evidence_job = pool.submit(
            nova.ask_json, prompts.SYSTEM, evidence_prompt, evidence_images(inp.images)
        )
        gesture_job = pool.submit(
            nova.ask_json, prompts.SYSTEM, prompts.GESTURE_PROMPT, [ModelImage(inp.images[1], "Image 1:")]
        )
        product_job = None
        if use_product:
            listing = inp.listing_images[:2]
            if inp.claim_type == "wrong_item":
                product_prompt = prompts.WRONG_ITEM_PROMPT.format(
                    listing_count=len(listing),
                    product=inp.product,
                    variant=inp.variant.replace('"', "'"),
                    issue=inp.description.replace('"', "'")[:300],
                )
            else:
                product_prompt = prompts.PRODUCT_PROMPT.format(
                    listing_count=len(listing), product=inp.product
                )
            product_images = [ModelImage(data, f"Listing photo {i + 1}:") for i, data in enumerate(listing)]
            product_images += [
                ModelImage(inp.images[0], "Buyer photo A:"),
                ModelImage(inp.images[2], "Buyer photo B:"),
            ]
            product_job = pool.submit(nova.ask_json, prompts.SYSTEM, product_prompt, product_images)
        forensics = analyze(
            inp.images,
            listing_images=inp.listing_images,
            issued_at=inp.issued_at,
            now=now,
            captured_at=inp.captured_at,
            check_capture_time=inp.check_capture_time,
            previous_hashes=inp.previous_hashes,
        )
        ev = Evidence.parse(evidence_job.result().data)
        ev.add_focused_gesture(focused_gesture(gesture_job))
        product_data = product_job.result().data if product_job else None

    challenge, passed, any_evidence = challenge_signal(ev, inp)
    verified = set()
    if ev.shows_gesture(prompts.GESTURE_KEYS.get(inp.gesture), image1_only=True):
        verified.add(1)
    if ev.code_image2 == inp.code:
        verified.add(2)
    forensics.relax_listing_duplicate(verified)
    signals = [
        challenge,
        product_signal(product_data if use_product else None, inp),
        angle_signal(ev),
        damage_signal(ev, inp),
        forensics_signal(forensics),
    ]
    if signals[1].status == "not_applicable":
        redistribute(signals)
    score, verdict, notes = decide(signals, passed, any_evidence, forensics, ev, inp.claim_type)
    if ev.instruction_text:
        notes.append("Ảnh có chữ giống câu lệnh, đã bỏ qua")
    action, summary, explanation, reply = texts(verdict, signals, notes, inp.claim_type)
    return VerifyResult(
        signals=signals,
        score=score,
        verdict=verdict,
        recommended_action=action,
        summary=summary,
        explanation=explanation,
        suggested_reply=reply,
        safety_notes=notes,
        latency_ms=int((clock() - started) * 1000),
        image_hashes=forensics.hashes,
    )
