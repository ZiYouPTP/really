"""Tín hiệu pháp y ảnh (10 điểm), không dùng mô hình.

Frontend chụp qua canvas nên ảnh thật KHÔNG có EXIF; thiếu EXIF vì thế không bị trừ điểm. Các dấu hiệu:

- Thời điểm chụp (captured_at do app gửi, hoặc EXIF nếu có) sớm hơn lúc cấp thử thách: ảnh có từ trước.
- Siêu dữ liệu của công cụ tạo hoặc sửa ảnh (C2PA "trainedAlgorithmicMedia", Gemini, Photoshop...).
- Ảnh gần trùng ảnh shop đăng bán (dHash 256 bit): ảnh lấy lại hoặc sửa từ ảnh của shop.
- Ảnh gần trùng (nhưng không y hệt) ảnh của một khiếu nại trước: ảnh cũ bị sửa số trên giấy hoặc sửa vết
  hỏng để qua thử thách mới. Gửi lại y nguyên ảnh cũ thì không cần bắt ở đây vì mã thử thách đã khác.
- Hai ảnh khiếu nại giống hệt nhau; ảnh PNG (không đến từ camera trong app).

"Dấu hiệu mạnh" (strong) khiến quy tắc an toàn hạ kết luận xuống SUSPECTED_FAKE.
"""

import io
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from PIL import ExifTags, Image, ImageOps

HASH_SIZE = 16  # 16 x 16 = 256 bit
# Đo trên eval/: ảnh AI sửa từ ảnh shop cách 70–91 bit, ảnh chụp thật cách ít nhất 101 bit.
LISTING_DUPLICATE_BITS = 92
# Đo trên eval/: ảnh bị sửa mã hoặc sửa vết hỏng cách ảnh gốc 4–18 bit; hai ca khác nhau cách nhau ít nhất
# 66 bit, nhưng ảnh cử chỉ và ảnh mã của CÙNG một lần chụp (cùng chỗ, chụp liền nhau) có thể chỉ cách 40 bit.
# 0 bit là gửi lại y nguyên (ví dụ chạy lại bộ đánh giá).
EDITED_REUSE_BITS = 24
SELF_DUPLICATE_BITS = 12
CLOCK_SKEW = timedelta(seconds=5)
FUTURE_TOLERANCE = timedelta(minutes=2)
EXIF_OLD_PHOTO = timedelta(hours=24)  # EXIF không có múi giờ nên chỉ bắt ảnh cũ hơn hẳn

AI_MARKERS = (
    b"trainedAlgorithmicMedia",
    b"c2pa",
    b"Gemini",
    b"Made with Google AI",
    b"DALL-E",
    b"Midjourney",
    b"Stable Diffusion",
    b"Adobe Firefly",
)
EDITOR_SOFTWARE = ("photoshop", "gimp", "snapseed", "picsart", "lightroom", "canva", "meitu", "facetune")


LISTING_DUPLICATE_TEXT = "Ảnh gần trùng ảnh shop đăng bán"


@dataclass
class Finding:
    penalty: int
    text: str
    strong: bool = False


@dataclass
class ForensicsResult:
    score: int
    findings: list[Finding] = field(default_factory=list)
    hashes: list[int] = field(default_factory=list)  # dHash của 3 ảnh, lưu kèm khiếu nại để so lần sau
    listing_near: list[int] = field(default_factory=list)  # chỉ số ảnh ([1], [2]) gần trùng ảnh shop

    def relax_listing_duplicate(self, verified: set[int]) -> None:
        """Hạ "gần trùng ảnh shop" thành dấu hiệu nhẹ khi mọi ảnh gần trùng đều chứa phần thử thách vừa cấp
        (ảnh [1] có cử chỉ, ảnh [2] có mã): ảnh shop lấy lại không thể có những thứ này, nên gần trùng chỉ do
        chụp cùng nơi (mặt bàn, nền tường). Tính lại điểm."""
        if not self.listing_near or not set(self.listing_near) <= verified:
            return
        for finding in self.findings:
            if finding.text == LISTING_DUPLICATE_TEXT and finding.strong:
                finding.strong = False
                finding.penalty = 20
                finding.text = "Nền ảnh giống ảnh shop đăng bán (cùng nơi chụp)"
        self.score = max(0, 100 - sum(finding.penalty for finding in self.findings))

    @property
    def strong(self) -> bool:
        return any(finding.strong for finding in self.findings)

    def detail(self) -> str:
        if not self.findings:
            return "Không thấy dấu hiệu chỉnh sửa, ảnh cũ hay ảnh lấy lại của shop"
        return "; ".join(finding.text for finding in self.findings)


def dhash(image: Image.Image) -> int:
    gray = image.convert("L").resize((HASH_SIZE + 1, HASH_SIZE), Image.Resampling.LANCZOS)
    pixels = gray.tobytes()
    width = HASH_SIZE + 1
    bits = 0
    for row in range(HASH_SIZE):
        for col in range(HASH_SIZE):
            left = pixels[row * width + col]
            right = pixels[row * width + col + 1]
            bits = (bits << 1) | (left > right)
    return bits


def distance(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def _open(data: bytes) -> Image.Image:
    image = Image.open(io.BytesIO(data))
    image.load()
    return image


def _exif_datetime(image: Image.Image) -> datetime | None:
    exif = image.getexif()
    raw = exif.get_ifd(ExifTags.IFD.Exif).get(ExifTags.Base.DateTimeOriginal) or exif.get(
        ExifTags.Base.DateTime
    )
    if not raw:
        return None
    try:
        return datetime.strptime(str(raw).strip(), "%Y:%m:%d %H:%M:%S").replace(tzinfo=UTC)
    except ValueError:
        return None


def _software(image: Image.Image) -> str:
    return str(image.getexif().get(ExifTags.Base.Software, "")).lower()


def parse_time(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def analyze(
    images: list[bytes],
    *,
    listing_images: list[bytes],
    issued_at: datetime | None,
    now: datetime,
    captured_at: list[str | None],
    check_capture_time: bool = True,
    previous_hashes: list[int] | None = None,
) -> ForensicsResult:
    findings: list[Finding] = []
    opened = [_open(data) for data in images]

    # 1. Thời điểm chụp
    if check_capture_time and issued_at is not None:
        times = [parse_time(captured_at[i] if i < len(captured_at) else None) for i in range(len(images))]
        if any(t is not None and t < issued_at - CLOCK_SKEW for t in times):
            findings.append(Finding(50, "Có ảnh ghi giờ chụp trước lúc cấp thử thách", strong=True))
        elif any(t is not None and t > now + FUTURE_TOLERANCE for t in times):
            findings.append(Finding(20, "Giờ chụp của ảnh lệch về tương lai"))
        elif any(t is None for t in times):
            findings.append(Finding(10, "Thiếu giờ chụp của ảnh"))
        exif_times = [_exif_datetime(image) for image in opened]
        if any(t is not None and t < issued_at - EXIF_OLD_PHOTO for t in exif_times):
            findings.append(Finding(50, "Dữ liệu EXIF cho thấy ảnh chụp từ trước", strong=True))

    # 2. Siêu dữ liệu công cụ AI hoặc phần mềm sửa ảnh
    if any(marker in data for data in images for marker in AI_MARKERS):
        findings.append(Finding(60, "Ảnh mang siêu dữ liệu của công cụ tạo ảnh AI", strong=True))
    elif any(name in _software(image) for image in opened for name in EDITOR_SOFTWARE):
        findings.append(Finding(40, "Ảnh đã qua phần mềm chỉnh sửa"))

    # 3. Gần trùng ảnh shop đăng bán (bỏ ảnh [0] vì là ảnh cận, dễ trùng nền một cách tình cờ)
    hashes = [dhash(ImageOps.exif_transpose(image)) for image in opened]
    listing_near: list[int] = []
    if listing_images:
        listing_hashes = [dhash(ImageOps.exif_transpose(_open(data))) for data in listing_images]
        listing_near = [
            index
            for index in (1, 2)
            if index < len(hashes)
            and min(distance(hashes[index], ref) for ref in listing_hashes) <= LISTING_DUPLICATE_BITS
        ]
        if listing_near:
            findings.append(Finding(70, LISTING_DUPLICATE_TEXT, strong=True))
    if previous_hashes:
        near = [distance(h, old) for h in hashes[1:] for old in previous_hashes]
        if any(0 < d <= EDITED_REUSE_BITS for d in near):
            findings.append(
                Finding(70, "Ảnh gần trùng ảnh của một khiếu nại trước nhưng đã bị chỉnh sửa", strong=True)
            )

    # 4. Ảnh khiếu nại trùng nhau, ảnh không đến từ camera
    if any(
        distance(hashes[i], hashes[j]) <= SELF_DUPLICATE_BITS
        for i in range(len(hashes))
        for j in range(i + 1, len(hashes))
    ):
        findings.append(Finding(30, "Có hai ảnh gần như giống hệt nhau"))
    if any(image.format == "PNG" for image in opened):
        findings.append(Finding(10, "Có ảnh PNG, không phải ảnh chụp từ camera trong app"))

    score = max(0, 100 - sum(finding.penalty for finding in findings))
    return ForensicsResult(score=score, findings=findings, hashes=hashes, listing_near=listing_near)
