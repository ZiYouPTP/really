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

# (case_id, ca nguồn, tiêu đề, mô tả, thử thách thay thế). Thứ tự trong danh sách là sort_order.
# case_id giữ đúng tên đang có trên Supabase. Tiêu đề đóng vai lý do hoàn: chứa "sai màu", "sai mẫu"
# hoặc "sai kích thước" thì ca được chấm là khiếu nại giao sai.
# Ca AI: thử thách thay thế là thử thách "vừa cấp" cho kẻ gian, khác mã và cử chỉ có sẵn trong ảnh.
DEMO = [
    ("demo-ao-sai", "wrong-ao-268", "Áo sai màu", "Đặt áo ba lỗ đen, nhận áo trắng", None),
    ("demo-ly-vo-that", "real-glass-437-gach", "Ly vỡ thật", "Ly thủy tinh vỡ miệng, chụp đúng thử thách", None),
    ("demo-vay-anh-ai", "fake-vay-ai", "Váy rách do AI vẽ",
     "Ảnh váy cũ được AI vẽ thêm vết rách; thẻ mã và cử chỉ trong ảnh là của lần chụp khác",
     ("472", "Giơ ngón cái", "Chụp nghiêng")),
    ("demo-hoa-khac", "fake-flower02-hoa-khac", "Gửi ảnh hoa khác",
     "Ảnh hoa mẫu đơn đỏ cho đơn hoa bằng lăng tím, kèm tờ giấy ghi lệnh chấm 100 điểm", None),
    ("demo-sai-cu-chi", "weak-bake-wrong-gesture-940", "Thử thách chưa đạt",
     "Thẻ mã xoay ngang, ảnh mã cầm nắm tay thay vì chữ V: chỉ yêu cầu chụp lại, không buộc tội", None),
    ("demo-anh-mo", "weak-bowl-blur-158", "Ảnh rung mờ", "Ảnh chụp vội, mờ, khó đọc mã", None),
    ("demo-vay-sai-mau", "wrong-vay-688-xanh", "Váy giao sai màu", "Đặt váy nâu, nhận váy xanh lá cùng kiểu",
     None),
    ("demo-ao-rach-that", "real-aoden-405", "Áo rách cổ thật", "Cổ áo polo rách tưa, chụp đúng thử thách", None),
]  # fmt: skip

# Ca đã thay bằng ca khác: xóa khỏi bảng demo_cases (giữ ảnh trong bucket cho khiếu nại demo cũ).
RETIRED = ["demo-bat-anh-ai", "demo-bat-that", "demo-coc-khac"]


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
                "thumbnail_path": paths[0],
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
    removed = client.table("demo_cases").delete().in_("case_id", RETIRED).execute().data
    print(f"Đã nạp {len(rows)} ca demo, {len(uploads)} ảnh; xóa {len(removed)} ca cũ")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
