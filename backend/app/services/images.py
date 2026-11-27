"""Kiểm tra ảnh gửi lên theo giới hạn trong docs/api-contract.md (v1.2)."""

from fastapi import UploadFile

from app.errors import ApiError

CLAIM_IMAGE_COUNT = 3
MAX_IMAGE_BYTES = int(1.5 * 1024 * 1024)
MAX_TOTAL_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png"}
# Chữ ký đầu tệp: JPEG bắt đầu bằng FF D8 FF, PNG bằng 89 50 4E 47.
MAGIC = (b"\xff\xd8\xff", b"\x89PNG")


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
        if image.content_type not in ALLOWED_TYPES or not data.startswith(MAGIC):
            raise ApiError(
                "validation_error",
                422,
                f"Ảnh {index + 1} phải là JPEG hoặc PNG",
                {"field": "images", "image_index": index},
            )
        if len(data) > MAX_IMAGE_BYTES:
            raise ApiError(
                "file_too_large",
                413,
                f"Ảnh {index + 1} vượt quá 1,5 MB",
                {"field": "images", "image_index": index},
            )
        contents.append(data)

    if sum(len(data) for data in contents) > MAX_TOTAL_BYTES:
        raise ApiError("file_too_large", 413, "Tổng dung lượng ảnh vượt quá 5 MB", {"field": "images"})
    return contents
