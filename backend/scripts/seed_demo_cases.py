r"""Nạp ca demo cho trang /thu-ngay từ eval/cases.

Tải 3 ảnh mỗi ca lên bucket công khai product-images/demo/<case_id>/ và ghi bảng demo_cases.
Chạy lại an toàn (ghi đè ảnh, upsert theo case_id).

    .venv\Scripts\python scripts\seed_demo_cases.py --dry-run
    .venv\Scripts\python scripts\seed_demo_cases.py
"""

import argparse
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.config import get_settings  # noqa: E402

CASES = BACKEND.parent / "eval" / "cases"
BUCKET = "product-images"

# (case_id, ca nguồn, tiêu đề, mô tả, thử thách cho ca ảnh AI không có thử thách)
DEMO = [
    ("demo-bat-that", "real-bowl-268", "Bát mẻ thật", "Người mua chụp đúng mã, cử chỉ và góc trên điện thoại", None),
    ("demo-ly-vo-that", "real-glass-437", "Ly vỡ thật", "Ly thủy tinh vỡ miệng, chụp đúng thử thách", None),
    ("demo-bat-anh-ai", "fake-bowl-ai", "Bát vỡ do AI vẽ", "Ảnh shop bị sửa bằng AI để trông như bát vỡ",
     ("472", "Giơ ngón cái", "Chụp nghiêng")),
    ("demo-coc-khac", "fake-glass-wrong-product", "Gửi ảnh cốc khác", "Ảnh cốc bia vỡ gửi cho đơn ly Ice+",
     ("615", "Làm dấu OK", "Chụp nghiêng")),
    ("demo-sai-cu-chi", "weak-bake-wrong-gesture-940", "Sai cử chỉ", "Đúng mã nhưng nắm tay thay vì cử chỉ yêu cầu",
     None),
    ("demo-anh-mo", "weak-bowl-blur-158", "Ảnh rung mờ", "Ảnh chụp vội, mờ, khó đọc mã", None),
]  # fmt: skip


def main() -> int:
    parser = argparse.ArgumentParser(description="Nạp ca demo")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force", action="store_true", help="Ghi đè cả ca demo đã có trên Supabase")
    args = parser.parse_args()

    rows, uploads = [], []
    for order, (case_id, source, title, description, override) in enumerate(DEMO):
        meta = json.loads((CASES / source / "meta.json").read_text(encoding="utf-8"))
        challenge = meta.get("challenge") or {}
        code, gesture, angle = override or (
            challenge.get("code"),
            challenge.get("gesture"),
            challenge.get("angle"),
        )
        if not (code and gesture and angle):
            print(f"{case_id}: ca {source} thiếu mã, cử chỉ hoặc góc")
            return 1
        paths = [f"demo/{case_id}/{i}.jpg" for i in range(3)]
        uploads += [(path, CASES / source / f"{i}.jpg") for i, path in enumerate(paths)]
        rows.append(
            {
                "case_id": case_id,
                "title": title,
                "description": description,
                "order_id": meta["order_id"],
                "code": code,
                "gesture": gesture,
                "angle": angle,
                "image_paths": paths,
                "thumbnail_path": paths[2],
                "expected_verdict": meta["expected_verdict"],
                "sort_order": order,
            }
        )
        print(f"{case_id}: {source} -> {meta['order_id']}, mong đợi {meta['expected_verdict']}")
    if args.dry_run:
        return 0

    from supabase import create_client

    settings = get_settings()
    client = create_client(settings.supabase_url, settings.supabase_service_key)
    bucket = client.storage.from_(BUCKET)
    # Ca demo có thể đã được chỉnh tay trên Supabase: mặc định không ghi đè ca đã có.
    if not args.force:
        existing = {row["case_id"] for row in client.table("demo_cases").select("case_id").execute().data}
        skipped = [row["case_id"] for row in rows if row["case_id"] in existing]
        rows = [row for row in rows if row["case_id"] not in existing]
        uploads = [(path, file) for path, file in uploads if path.split("/")[1] not in skipped]
        if skipped:
            print(f"Bỏ qua ca đã có (dùng --force để ghi đè): {', '.join(skipped)}")
    for path, file in uploads:
        bucket.upload(path, file.read_bytes(), {"content-type": "image/jpeg", "upsert": "true"})
    if rows:
        client.table("demo_cases").upsert(rows).execute()
    print(f"Đã nạp {len(rows)} ca demo, {len(uploads)} ảnh")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
