r"""DATA-01: tải ảnh sản phẩm eval/products/<mã-đơn>/*.jpg lên bucket product-images.

Cập nhật orders.image_urls theo URL công khai. Chạy lại an toàn (ghi đè ảnh cùng tên).

    cd backend
    .venv\Scripts\python scripts\upload_product_images.py            # tải thật
    .venv\Scripts\python scripts\upload_product_images.py --dry-run  # chỉ liệt kê

Đọc SUPABASE_URL, SUPABASE_SERVICE_KEY từ backend/.env. Không in giá trị khóa.
"""

import argparse
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.config import get_settings  # noqa: E402

BUCKET = "product-images"
PRODUCTS = BACKEND.parent / "eval" / "products"
MAX_BYTES = 1_500_000


def collect() -> dict[str, list[Path]]:
    found: dict[str, list[Path]] = {}
    for folder in sorted(p for p in PRODUCTS.iterdir() if p.is_dir()):
        images = sorted(folder.glob("*.jpg"))
        if images:
            found[folder.name] = images
    return found


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="Chỉ liệt kê, không tải")
    args = parser.parse_args()

    products = collect()
    for order_id, images in products.items():
        for image in images:
            size = image.stat().st_size
            if size > MAX_BYTES:
                print(f"Ảnh quá 1,5 MB: {image} ({size} byte)")
                return 1
        print(f"{order_id}: {len(images)} ảnh")
    if args.dry_run:
        return 0

    from supabase import create_client

    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_key:
        print("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_KEY trong backend/.env")
        return 1
    client = create_client(settings.supabase_url, settings.supabase_service_key)
    bucket = client.storage.from_(BUCKET)

    for order_id, images in products.items():
        exists = client.table("orders").select("id").eq("id", order_id).execute().data
        if not exists:
            print(f"Bỏ qua {order_id}: không có trong bảng orders")
            continue
        urls = []
        for image in images:
            path = f"{order_id}/{image.name}"
            bucket.upload(
                path,
                image.read_bytes(),
                {"content-type": "image/jpeg", "upsert": "true", "cache-control": "86400"},
            )
            urls.append(bucket.get_public_url(path).rstrip("?"))
        client.table("orders").update({"image_urls": urls}).eq("id", order_id).execute()
        print(f"{order_id}: đã tải {len(urls)} ảnh, image_urls cập nhật")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
