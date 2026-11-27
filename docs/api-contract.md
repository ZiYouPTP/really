# Thỏa thuận API: Thật Không?

Frontend gọi 3 endpoint dưới đây. Khi biến `NEXT_PUBLIC_API_BASE_URL` trong `frontend/.env.local` để trống, frontend dùng API giả lập (`frontend/src/lib/api/mock.ts`) trả về đúng định dạng này. Backend chỉ cần trả JSON khớp kiểu trong `frontend/src/lib/api/types.ts`.

## `POST /challenge`

Tạo thử thách chụp xác thực. Thử thách hết hạn sau 120 giây.

Request (JSON):

```json
{ "order_id": "DH-240117" }
```

Response:

```json
{
  "challenge_id": "ch_8f2a1c",
  "code": "472",
  "gesture": "Giơ 2 ngón tay cạnh sản phẩm",
  "angle": "Chụp từ trên xuống",
  "expires_at": "2026-11-25T14:04:00.000Z"
}
```

## `POST /verify-claim`

Thẩm định ảnh khiếu nại. Gửi `multipart/form-data`:

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `challenge_id` | text | Lấy từ `/challenge` |
| `order_id` | text | Mã đơn hàng |
| `description` | text | Mô tả lỗi người mua nhập |
| `images` | file (lặp lại 2–3 lần) | JPEG chụp trong app, theo thứ tự |
| `captured_at` | text (lặp lại, ISO 8601) | Thời điểm chụp từng ảnh, cùng thứ tự với `images` |

Response:

```json
{
  "verdict": "TRUSTED",
  "score": 91,
  "summary": "Ảnh đáp ứng đúng thử thách và khớp sản phẩm gốc",
  "explanation": "…",
  "recommended_action": "REFUND",
  "suggested_reply": "…",
  "signals": [
    {
      "id": "challenge",
      "label": "Đúng thử thách",
      "weight": 40,
      "score": 96,
      "status": "pass",
      "detail": "Thấy rõ mã 472 viết tay và 2 ngón tay",
      "regions": [
        { "image_index": 0, "x": 0.12, "y": 0.58, "w": 0.22, "h": 0.14, "note": "Mã 472 trên giấy" }
      ]
    }
  ]
}
```

- `verdict`: `TRUSTED` (điểm ≥ 75), `NEED_MORE_EVIDENCE` (40–74), `SUSPECTED_FAKE` (< 40).
- `recommended_action`: `REFUND`, `REQUEST_MORE_PHOTOS`, `HUMAN_REVIEW`.
- `signals[].id`: `challenge` (trọng số 40), `product_match` (25), `angle_consistency` (15), `damage_plausibility` (10), `forensics` (10).
- `signals[].score` và `score`: thang 0–100. `status`: `pass`, `warn`, `fail`.
- `regions`: tọa độ chuẩn hóa 0–1 theo ảnh thứ `image_index` (gốc trên trái), để frontend khoanh vùng.

## `POST /verify-listing`

Chưa dùng ở bản frontend hiện tại; định dạng sẽ chốt khi làm màn "Kiểm tra ảnh sản phẩm".

## Lỗi

Trả mã HTTP 4xx/5xx kèm JSON `{ "error": "challenge_expired", "message": "Thử thách đã hết hạn" }`. Mã lỗi frontend xử lý riêng: `challenge_expired`.

## CORS

Backend cần cho phép origin của frontend (lúc phát triển: `http://localhost:3000`).
