"""Kiểm tra ảnh gửi lên theo giới hạn trong docs/api-contract.md."""

from fastapi import UploadFile

from app.errors import ApiError

MIN_IMAGES = 2
MAX_IMAGES = 3
MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png"}
# Chữ ký đầu tệp: JPEG bắt đầu bằng FF D8 FF, PNG bằng 89 50 4E 47.
MAGIC = (b"\xff\xd8\xff", b"\x89PNG")


async def read_images(images: list[UploadFile]) -> list[bytes]:
    if not MIN_IMAGES <= len(images) <= MAX_IMAGES:
        raise ApiError("invalid_image", 422, f"Cần {MIN_IMAGES}–{MAX_IMAGES} ảnh, nhận được {len(images)}")

    contents: list[bytes] = []
    for index, image in enumerate(images, start=1):
        data = await image.read()
        if image.content_type not in ALLOWED_TYPES or not data.startswith(MAGIC):
            raise ApiError("invalid_image", 422, f"Ảnh {index} phải là JPEG hoặc PNG")
        if len(data) > MAX_IMAGE_BYTES:
            raise ApiError("invalid_image", 422, f"Ảnh {index} vượt quá 2 MB")
        contents.append(data)

    if sum(len(data) for data in contents) > MAX_TOTAL_BYTES:
        raise ApiError("invalid_image", 422, "Tổng dung lượng ảnh vượt quá 5 MB")
    return contents
