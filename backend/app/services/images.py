"""Kiểm tra ảnh gửi lên theo giới hạn trong docs/api-contract.md (v1.2)."""

import io

from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError

from app.errors import ApiError

CLAIM_IMAGE_COUNT = 3
MAX_IMAGE_BYTES = int(1.5 * 1024 * 1024)
MAX_TOTAL_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png"}
# Chữ ký đầu tệp: JPEG bắt đầu bằng FF D8 FF, PNG bằng 89 50 4E 47.
MAGIC = (b"\xff\xd8\xff", b"\x89PNG")
# Ảnh 1,5 MB có thể khai báo kích thước cực lớn (decompression bomb); 40 MP đủ cho mọi camera điện thoại.
MAX_PIXELS = 40_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def decodable(data: bytes) -> bool:
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.width * image.height > MAX_PIXELS:
                return False
            image.verify()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        return False
    return True


async def read_claim_images(images: list[UploadFile]) -> list[bytes]:
    """Đúng 3 ảnh: [0] cận chỗ hỏng, [1] cử chỉ, [2] mã viết tay theo góc."""
    if len(images) != CLAIM_IMAGE_COUNT:
        raise ApiError(
            "validation_error",
            422,
            f"Cần đúng {CLAIM_IMAGE_COUNT} ảnh, nhận được {len(images)}",
            {"field": "images"},
        )

    contents: list[bytes] = []
    for index, image in enumerate(images):
        data = await image.read()
        if len(data) > MAX_IMAGE_BYTES:
            raise ApiError(
                "file_too_large",
                413,
                f"Ảnh {index + 1} vượt quá 1,5 MB",
                {"field": "images", "image_index": index},
            )
        if image.content_type not in ALLOWED_TYPES or not data.startswith(MAGIC) or not decodable(data):
            raise ApiError(
                "validation_error",
                422,
                f"Ảnh {index + 1} phải là JPEG hoặc PNG",
                {"field": "images", "image_index": index},
            )
        contents.append(data)

    if sum(len(data) for data in contents) > MAX_TOTAL_BYTES:
        raise ApiError("file_too_large", 413, "Tổng dung lượng ảnh vượt quá 5 MB", {"field": "images"})
    return contents
