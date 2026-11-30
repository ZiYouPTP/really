"""Ảnh shop đăng bán (bucket product-images, công khai) để so khớp sản phẩm và pháp y.

Tải qua HTTP với hạn ngắn và nhớ trong tiến trình: ảnh sản phẩm ít đổi, Lambda dùng lại giữa các lần gọi.
Tải lỗi thì bỏ qua ảnh đó; không có ảnh nào thì product_match là not_applicable.
"""

import logging
from collections.abc import Callable
from functools import lru_cache

import httpx

log = logging.getLogger(__name__)

MAX_REFERENCE_BYTES = 3_000_000
ReferenceLoader = Callable[[list[str]], list[bytes]]


@lru_cache(maxsize=64)
def _fetch(url: str) -> bytes | None:
    try:
        response = httpx.get(url, timeout=3.0, follow_redirects=True)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        log.warning("Không tải được ảnh shop %s: %s", url, exc)
        return None
    if len(response.content) > MAX_REFERENCE_BYTES:
        return None
    return response.content


def load_listing_images(urls: list[str], limit: int = 2) -> list[bytes]:
    images = []
    for url in urls[:limit]:
        data = _fetch(url)
        if data:
            images.append(data)
    return images


def get_reference_loader() -> ReferenceLoader:
    """Dependency của FastAPI; test thay bằng hàm trả ảnh có sẵn."""
    return load_listing_images
