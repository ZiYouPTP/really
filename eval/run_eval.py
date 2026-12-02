r"""Chạy toàn bộ ca trong eval/cases qua POST /eval/verify, in bảng kết quả, ghi eval/RESULTS.md.

    cd backend
    .venv\Scripts\python ..\eval\run_eval.py                                   # máy local :8000
    .venv\Scripts\python ..\eval\run_eval.py --base-url https://<lambda-url>/api/v1

Khóa X-Admin-Key lấy từ biến môi trường ADMIN_KEY, nếu không có thì đọc ADMIN_KEY trong backend/.env.
Script không in khóa. Ca có mã hoặc cử chỉ null (ảnh quá mờ) được cấp mã, cử chỉ bất kỳ.
Mỗi ca tính 1 lượt vào trần 300 lần thẩm định mỗi ngày.
"""

import argparse
import json
import os
import random
import statistics
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

EVAL = Path(__file__).resolve().parent
CASES = EVAL / "cases"
BACKEND = EVAL.parent / "backend"
VERDICTS = ("TRUSTED", "NEED_MORE_EVIDENCE", "SUSPECTED_FAKE")
SIGNALS = ("challenge", "product_match", "angle_consistency", "damage_plausibility", "forensics")
SHORT = {"TRUSTED": "Đáng tin", "NEED_MORE_EVIDENCE": "Cần thêm", "SUSPECTED_FAKE": "Nghi giả"}
GROUPS = ("real", "missing", "fake")
# Khiếu nại giao sai: thống kê riêng (kết luận, hành động gợi ý), không tính vào độ chính xác 3 nhóm trên.
WRONG_ITEM = "wrong_item"
LEVELS = ("easy", "medium", "hard")
EXPECTED = {"real": "TRUSTED", "missing": "NEED_MORE_EVIDENCE", "fake": "SUSPECTED_FAKE"}
FALLBACK_GESTURE = "Giơ ngón cái"
FALLBACK_ANGLE = "Chụp nghiêng"
VIETNAM = timezone(timedelta(hours=7))


def admin_key() -> str:
    key = os.environ.get("ADMIN_KEY", "").strip()
    if key:
        return key
    env = BACKEND / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "ADMIN_KEY":
                return value.strip().strip("'\"")
    return ""


def load_cases(only: list[str]) -> list[dict]:
    cases = []
    for meta_path in sorted(CASES.glob("*/meta.json")):
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if only and not any(part in meta["case_id"] for part in only):
            continue
        meta["dir"] = meta_path.parent
        cases.append(meta)
    # Ca thật chạy trước: ca "ảnh cũ bị sửa" cần ảnh gốc đã được gửi ở một khiếu nại trước, như ngoài đời.
    order = {group: index for index, group in enumerate((*GROUPS, WRONG_ITEM))}
    return sorted(cases, key=lambda meta: (order.get(meta["group"], len(GROUPS)), meta["case_id"]))


def challenge_for(meta: dict, rng: random.Random) -> tuple[str, str, str]:
    """Ca AI không có thử thách: cấp mã ngẫu nhiên như khi kẻ gian nhận một thử thách thật."""
    challenge = meta.get("challenge") or {}
    code = challenge.get("code") or f"{rng.randrange(1000):03d}"
    return code, challenge.get("gesture") or FALLBACK_GESTURE, challenge.get("angle") or FALLBACK_ANGLE


def run_case(client: httpx.Client, base_url: str, key: str, meta: dict, rng: random.Random) -> dict:
    code, gesture, angle = challenge_for(meta, rng)
    files = [
        ("images", (f"{i}.jpg", (meta["dir"] / f"{i}.jpg").read_bytes(), "image/jpeg")) for i in range(3)
    ]
    data = {
        "order_id": meta["order_id"],
        "code": code,
        "gesture": gesture,
        "angle": angle,
        "description": meta.get("description", ""),
        "issue": meta.get("issue", ""),
    }
    started = time.monotonic()
    try:
        res = client.post(f"{base_url}/eval/verify", data=data, files=files, headers={"X-Admin-Key": key})
    except httpx.HTTPError as exc:
        return {"error": type(exc).__name__, "wall_ms": int((time.monotonic() - started) * 1000)}
    wall_ms = int((time.monotonic() - started) * 1000)
    if res.status_code != 200:
        try:
            error = res.json()["error"]["code"]
        except (ValueError, KeyError, TypeError):
            error = f"http_{res.status_code}"
        return {"error": error, "wall_ms": wall_ms}
    body = res.json()
    return {
        "verdict": body["verdict"],
        "score": body["score"],
        "action": body.get("recommended_action"),
        "claim_type": body.get("claim_type"),
        "latency_ms": body.get("latency_ms"),
        "wall_ms": wall_ms,
        "signals": {s["id"]: s["score"] for s in body["signals"]},
        "details": {s["id"]: s["detail"] for s in body["signals"]},
    }


def summarize(rows: list[dict]) -> dict:
    by_group: dict[str, list[bool]] = defaultdict(list)
    by_level: dict[tuple[str, str], list[bool]] = defaultdict(list)
    confusion: Counter = Counter()
    latencies = []
    errors = 0
    wrong_items = [row for row in rows if row["group"] == WRONG_ITEM]
    for row in rows:
        result = row["result"]
        if row["group"] == WRONG_ITEM:
            if "error" in result:
                errors += 1
            elif result.get("latency_ms") is not None:
                latencies.append(result["latency_ms"])
            continue
        if "error" in result:
            errors += 1
            by_group[row["group"]].append(False)
            by_level[(row["group"], row["difficulty"])].append(False)
            continue
        ok = result["verdict"] == row["expected"]
        by_group[row["group"]].append(ok)
        by_level[(row["group"], row["difficulty"])].append(ok)
        confusion[(row["expected"], result["verdict"])] += 1
        if result.get("latency_ms") is not None:
            latencies.append(result["latency_ms"])
    return {
        "accuracy": {group: (sum(oks), len(oks)) for group, oks in by_group.items()},
        "by_level": {key: (sum(oks), len(oks)) for key, oks in by_level.items()},
        "overall": (sum(sum(oks) for oks in by_group.values()), len(rows) - len(wrong_items)),
        "wrong_item": wrong_items,
        "confusion": confusion,
        "latency_avg": statistics.mean(latencies) if latencies else None,
        "latency_p50": statistics.median(latencies) if latencies else None,
        "latency_max": max(latencies) if latencies else None,
        "errors": errors,
    }


def pct(ok: int, total: int) -> str:
    return f"{ok}/{total} ({100 * ok / total:.0f}%)" if total else "0/0"


NOTES_HEADING = "\n## Ghi chú cho slide"


def kept_notes(path: Path) -> str:
    """Giữ phần ghi chú viết tay (từ mục "Ghi chú cho slide" trở xuống) khi ghi đè kết quả."""
    if not path.exists():
        return ""
    text = path.read_text(encoding="utf-8")
    index = text.find(NOTES_HEADING)
    return text[index:] if index >= 0 else ""


def wrong_item_lines(rows: list[dict]) -> list[str]:
    """Giao sai: đúng khi kết luận khớp mong đợi, nhận ra loại wrong_item và không bao giờ gợi ý REFUND."""
    if not rows:
        return []
    ok = sum(1 for row in rows if wrong_item_ok(row))
    no_refund = sum(1 for row in rows if "error" not in row["result"] and row["result"]["action"] != "REFUND")
    lines = [
        "",
        f"## Khiếu nại giao sai (`{WRONG_ITEM}`)",
        "",
        f"Đúng {pct(ok, len(rows))}; không gợi ý hoàn tiền tự động {pct(no_refund, len(rows))}.",
        "",
        "| Ca | Mong đợi | Kết luận | Hành động gợi ý | Loại khiếu nại | Điểm |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        result = row["result"]
        if "error" in result:
            lines.append(f"| `{row['case_id']}` | {SHORT[row['expected']]} | lỗi `{result['error']}` | | | |")
            continue
        mark = "" if wrong_item_ok(row) else " (sai)"
        lines.append(
            f"| `{row['case_id']}` | {SHORT[row['expected']]} | {SHORT[result['verdict']]}{mark} | "
            f"{result['action']} | {result['claim_type']} | {result['score']} |"
        )
    return lines


def wrong_item_ok(row: dict) -> bool:
    result = row["result"]
    return (
        "error" not in result
        and result["verdict"] == row["expected"]
        and result.get("claim_type") == WRONG_ITEM
        and result.get("action") != "REFUND"
    )


def render(rows: list[dict], summary: dict, base_url: str) -> str:
    now = datetime.now(VIETNAM).strftime("%H:%M ngày %d/%m/%Y")
    lines = [
        "# Kết quả đánh giá",
        "",
        f"Chạy lúc {now} (giờ Việt Nam) qua `POST /eval/verify` tại `{httpx.URL(base_url).host}`, "
        f"{len(rows)} ca trong `eval/cases`. Nhóm `{WRONG_ITEM}` (giao sai) thống kê riêng, không tính vào "
        "độ chính xác ba nhóm đầu.",
        "",
        "## Độ chính xác theo nhóm",
        "",
        "| Nhóm | Kết luận mong đợi | Đúng |",
        "| --- | --- | --- |",
    ]
    for group in GROUPS:
        lines.append(f"| `{group}` | {EXPECTED[group]} | {pct(*summary['accuracy'].get(group, (0, 0)))} |")
    lines.append(f"| Tổng | | {pct(*summary['overall'])} |")
    header = " | ".join(SHORT[v] for v in VERDICTS)
    lines += ["", "## Theo nhóm và độ khó", "", "| Nhóm | " + " | ".join(LEVELS) + " |"]
    lines.append("| --- |" + " --- |" * len(LEVELS))
    for group in GROUPS:
        cells = " | ".join(pct(*summary["by_level"].get((group, level), (0, 0))) for level in LEVELS)
        lines.append(f"| `{group}` | {cells} |")
    lines += ["", "## Ma trận nhầm lẫn", "", f"| Mong đợi \\ Kết luận | {header} |"]
    lines.append("| --- |" + " --- |" * len(VERDICTS))
    for exp in VERDICTS:
        cells = " | ".join(str(summary["confusion"].get((exp, got), 0)) for got in VERDICTS)
        lines.append(f"| {SHORT[exp]} | {cells} |")
    lines += wrong_item_lines(summary["wrong_item"])
    lines += ["", "## Thời gian xử lý trên server", ""]
    if summary["latency_avg"] is not None:
        lines.append(
            f"Trung bình {summary['latency_avg'] / 1000:.1f} giây, "
            f"trung vị {summary['latency_p50'] / 1000:.1f} giây, "
            f"lâu nhất {summary['latency_max'] / 1000:.1f} giây."
        )
    else:
        lines.append("Chưa có ca nào chạy thành công.")
    if summary["errors"]:
        lines += ["", f"{summary['errors']} ca lỗi (tính là sai)."]
    lines += [
        "",
        "## Từng ca",
        "",
        "| Ca | Nhóm | Độ khó | Mong đợi | Kết luận | Điểm | Thử thách | Sản phẩm | Góc | Vết hỏng "
        "| Pháp y | Giây |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        result = row["result"]
        head = f"| `{row['case_id']}` | {row['group']} | {row['difficulty']} | {SHORT[row['expected']]} |"
        if "error" in result:
            lines.append(f"{head} lỗi `{result['error']}` |" + " |" * 8)
            continue
        signals = result["signals"]
        mark = "" if result["verdict"] == row["expected"] else " (sai)"
        scores = " | ".join(str(signals.get(name)) for name in SIGNALS)
        seconds = (result.get("latency_ms") or 0) / 1000
        verdict = f"{SHORT[result['verdict']]}{mark}"
        lines.append(f"{head} {verdict} | {result['score']} | {scores} | {seconds:.1f} |")
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Chạy bộ đánh giá qua POST /eval/verify")
    parser.add_argument(
        "--base-url", default=os.environ.get("EVAL_API_BASE_URL", "http://localhost:8000/api/v1")
    )
    parser.add_argument("--only", nargs="*", default=[], help="Chỉ chạy ca có tên chứa chuỗi này")
    parser.add_argument("--out", default=str(EVAL / "RESULTS.md"))
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    key = admin_key()
    if not key:
        print("Thiếu ADMIN_KEY (biến môi trường hoặc backend/.env)")
        return 1
    base_url = args.base_url.rstrip("/")
    rng = random.Random(args.seed)
    rows = []
    with httpx.Client(timeout=60) as client:
        for meta in load_cases(args.only):
            result = run_case(client, base_url, key, meta, rng)
            rows.append(
                {
                    "case_id": meta["case_id"],
                    "group": meta["group"],
                    "expected": meta["expected_verdict"],
                    "difficulty": meta.get("difficulty", "medium"),
                    "result": result,
                }
            )
            shown = result.get("verdict") or f"lỗi {result['error']}"
            ok = "đúng" if result.get("verdict") == meta["expected_verdict"] else "SAI"
            print(f"{meta['case_id']:32} {meta['group']:8} {shown:24} {result.get('score', '')!s:>4} {ok}")

    summary = summarize(rows)
    print()
    for group in GROUPS:
        print(f"{group:8} {pct(*summary['accuracy'].get(group, (0, 0)))}")
    print(f"Tổng     {pct(*summary['overall'])}")
    if summary["wrong_item"]:
        ok = sum(1 for row in summary["wrong_item"] if wrong_item_ok(row))
        print(f"{WRONG_ITEM} {pct(ok, len(summary['wrong_item']))} (đúng kết luận, không REFUND)")
    for group in GROUPS:
        cells = "  ".join(
            f"{level} {pct(*summary['by_level'].get((group, level), (0, 0)))}" for level in LEVELS
        )
        print(f"  {group:8} {cells}")
    if summary["latency_avg"] is not None:
        print(f"Thời gian trung bình {summary['latency_avg'] / 1000:.1f} giây")
    out = Path(args.out)
    Path(args.out).write_text(render(rows, summary, base_url) + kept_notes(out), encoding="utf-8")
    print(f"Đã ghi {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
