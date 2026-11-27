# Thỏa thuận API: Thật Không? (v1.1)

Điểm nối duy nhất giữa frontend và backend. Đổi bất kỳ điều gì ở đây thì sửa tệp này trong PR riêng trước, A và B cùng duyệt. Kiểu dữ liệu tương ứng phía frontend nằm trong `frontend/src/lib/api/types.ts`; API giả lập trong `frontend/src/lib/api/mock.ts` phải trả đúng định dạng ở đây.

| Phiên bản | Ngày | Thay đổi |
| --- | --- | --- |
| v1 | 25/11/2026 | `/challenge`, `/verify-claim` |
| v1.1 | 27/11/2026 | Thêm `claim_id`, `images`, trạng thái `not_applicable`; thêm `/health`, `/demo-cases`, `/demo/{case_id}/verify`, `/eval/verify`, 3 endpoint dashboard (P1); chốt giới hạn ảnh, mã lỗi, giới hạn lượt |

## Quy ước chung

- Địa chỉ gốc: biến `NEXT_PUBLIC_API_BASE_URL` của frontend (Function URL của Lambda ở `ap-southeast-1`). Để trống thì frontend dùng API giả lập.
- Dữ liệu trả về luôn là JSON UTF-8. Thời gian theo ISO 8601 UTC, ví dụ `2026-11-27T07:04:00.000Z`.
- Mọi chữ hiển thị cho người dùng (`summary`, `explanation`, `suggested_reply`, `detail`, `note`, `message`) bằng tiếng Việt.
- CORS chỉ cho phép domain production và preview của Vercel cùng `http://localhost:3000`.
- Frontend chờ tối đa 20 giây cho mỗi request; backend cố gắng trả `/verify-claim` trong ≤ 10 giây (p95).

### Giới hạn ảnh

| Giới hạn | Giá trị |
| --- | --- |
| Số ảnh mỗi lần thẩm định | 2–3 |
| Định dạng | JPEG hoặc PNG |
| Dung lượng mỗi ảnh | ≤ 2 MB (frontend nén còn ≤ 600 KB, cạnh dài ≤ 1600 px) |
| Tổng dung lượng request | ≤ 5 MB (Lambda giới hạn 6 MB) |

### Giới hạn lượt

| Endpoint | Giới hạn |
| --- | --- |
| `POST /challenge` | 30 lượt mỗi IP mỗi giờ |
| `POST /verify-claim`, `POST /demo/{case_id}/verify` | 10 lượt mỗi IP mỗi giờ |
| Toàn hệ thống | 300 lượt gọi mô hình mỗi ngày; vượt thì trả `ai_unavailable` |
| `POST /eval/verify` | Không giới hạn lượt, nhưng vẫn tính vào trần 300 lượt/ngày |

Khi trả `rate_limited`, backend gửi kèm header `Retry-After` (giây).

### Định dạng lỗi

Mọi lỗi trả mã HTTP 4xx/5xx kèm:

```json
{ "error": "challenge_expired", "message": "Thử thách đã hết hạn. Hãy nhận thử thách mới" }
```

| `error` | HTTP | Khi nào | Frontend xử lý |
| --- | --- | --- | --- |
| `bad_request` | 400 | Thiếu trường hoặc sai kiểu | Hiện `message` |
| `unauthorized` | 401 | Thiếu hoặc sai `X-Admin-Key` | Không xảy ra ở frontend |
| `order_not_found` | 404 | `order_id` không có trong dữ liệu | Hiện `message` |
| `challenge_not_found` | 404 | `challenge_id` không tồn tại | Mời nhận thử thách mới |
| `claim_not_found` | 404 | `claim_id` không tồn tại | Hiện trạng thái rỗng |
| `demo_case_not_found` | 404 | `case_id` không tồn tại | Hiện `message` |
| `challenge_used` | 409 | Thử thách đã được dùng cho một khiếu nại | Mời nhận thử thách mới |
| `challenge_expired` | 410 | Quá 120 giây (cộng 15 giây trễ tải ảnh) | Mời nhận thử thách mới |
| `invalid_image` | 422 | Sai số lượng, định dạng hoặc dung lượng ảnh | Hiện `message`, cho chụp lại |
| `rate_limited` | 429 | Vượt giới hạn lượt | Hiện `message`, chờ theo `Retry-After` |
| `ai_unavailable` | 503 | Mô hình lỗi, quá 8 giây, hoặc vượt trần ngày | Hiện `message`, nút thử lại |
| `internal_error` | 500 | Lỗi khác | Hiện `message`, nút thử lại |

## Kiểu dữ liệu dùng chung

### `ClaimResult`

```json
{
  "claim_id": "clm_7f3a9c2e",
  "verdict": "TRUSTED",
  "score": 91,
  "summary": "Ảnh đáp ứng đúng thử thách và khớp sản phẩm gốc",
  "explanation": "Cả hai ảnh được chụp trong app trước khi thử thách hết hạn…",
  "recommended_action": "REFUND",
  "suggested_reply": "Chào bạn, shop đã xem ảnh và xác nhận…",
  "images": [
    "https://<supabase>/storage/v1/object/sign/claim-images/clm_7f3a9c2e/1.jpg?token=…",
    "https://<supabase>/storage/v1/object/sign/claim-images/clm_7f3a9c2e/2.jpg?token=…"
  ],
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

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `claim_id` | string | Mới ở v1.1. Dùng cho dashboard |
| `verdict` | `TRUSTED` \| `NEED_MORE_EVIDENCE` \| `SUSPECTED_FAKE` | Điểm ≥ 75 / 40–74 / < 40, sau khi áp quy tắc an toàn |
| `score` | số nguyên 0–100 | Trung bình có trọng số của `signals` |
| `recommended_action` | `REFUND` \| `REQUEST_MORE_PHOTOS` \| `HUMAN_REVIEW` | Theo `verdict` |
| `images` | string[] | Mới ở v1.1. URL ký hạn 10 phút, cùng thứ tự ảnh gửi lên |
| `signals` | `Signal[]` | Luôn đủ 5 phần tử theo thứ tự trong bảng dưới |

### `Signal`

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | `challenge` \| `product_match` \| `angle_consistency` \| `damage_plausibility` \| `forensics` | |
| `label` | string | Tên hiển thị tiếng Việt |
| `weight` | số | Trọng số đang áp dụng: 40, 25, 15, 10, 10 |
| `score` | số nguyên 0–100 | |
| `status` | `pass` \| `warn` \| `fail` \| `not_applicable` | `pass` ≥ 75, `warn` 40–74, `fail` < 40. `not_applicable` mới ở v1.1 |
| `detail` | string | Một câu giải thích |
| `regions` | `Region[]`, có thể vắng | Vùng khoanh trên ảnh |

Quy tắc `not_applicable`: chỉ dùng cho `product_match` của đơn `DH-FREE` ("Đồ vật bất kỳ"). Khi đó `weight` = 0, `score` = 0, và 4 tín hiệu còn lại giữ tỷ lệ 40 : 15 : 10 : 10 nhưng quy về tổng 100 (khoảng 53,3 / 20 / 13,3 / 13,3).

### `Region`

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `image_index` | số nguyên | Chỉ số ảnh trong `images`, bắt đầu từ 0 |
| `x`, `y`, `w`, `h` | số 0–1 | Tọa độ chuẩn hóa, gốc ở góc trên bên trái |
| `note` | string | Nhãn ngắn hiển thị cạnh vùng khoanh |

## Endpoint

### `GET /health`

Kiểm tra sống; truy vấn DB để Supabase gói miễn phí không tự tạm dừng. UptimeRobot gọi 5 phút một lần.

```json
{ "status": "ok", "version": "1.1.0", "db": "ok" }
```

DB lỗi thì trả 503 với `"db": "error"`.

### `POST /challenge`

Tạo thử thách. Hạn 120 giây theo giờ server, dùng một lần.

Request (JSON):

```json
{ "order_id": "DH-240117" }
```

Response 200:

```json
{
  "challenge_id": "ch_8f2a1c",
  "code": "472",
  "gesture": "Giơ 2 ngón tay cạnh sản phẩm",
  "angle": "Chụp từ trên xuống",
  "expires_at": "2026-11-27T07:04:00.000Z"
}
```

Lỗi: `bad_request`, `order_not_found`, `rate_limited`.

### `POST /verify-claim`

Thẩm định ảnh khiếu nại. Gửi `multipart/form-data`:

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `challenge_id` | text | Lấy từ `/challenge` |
| `order_id` | text | Phải trùng đơn của thử thách |
| `description` | text | Mô tả lỗi người mua nhập, ≤ 500 ký tự |
| `images` | file, lặp lại 2–3 lần | JPEG/PNG chụp trong app, theo thứ tự chụp |
| `captured_at` | text, lặp lại | Thời điểm chụp từng ảnh (ISO 8601), cùng thứ tự với `images` |

Response 200: `ClaimResult`.

Lỗi: `bad_request`, `challenge_not_found`, `challenge_used`, `challenge_expired`, `invalid_image`, `rate_limited`, `ai_unavailable`, `internal_error`.

### `GET /demo-cases`

Danh sách ca demo cho trang `/thu-ngay`.

```json
[
  {
    "case_id": "demo-coc-that",
    "title": "Cốc mẻ thật",
    "description": "Người mua chụp đúng thử thách 472 trên điện thoại",
    "order_id": "DH-240117",
    "thumbnail_url": "https://<supabase>/storage/v1/object/public/product-images/demo-coc-that.jpg"
  }
]
```

Kết luận kỳ vọng của từng ca không trả về, để giám khảo tự xem kết quả.

### `POST /demo/{case_id}/verify`

Chạy ca demo qua đúng pipeline thật. Không có body. Mỗi lần gọi là một lần thẩm định mới (gọi mô hình thật, lưu khiếu nại với `source = demo`).

Response 200: `ClaimResult` (`images` là ảnh của ca demo).

Lỗi: `demo_case_not_found`, `rate_limited`, `ai_unavailable`, `internal_error`.

### `POST /eval/verify`

Chỉ cho script đánh giá (`eval/run_eval.py`). Bắt buộc header `X-Admin-Key`. Bỏ qua hạn và quy tắc dùng một lần của thử thách; lưu khiếu nại với `source = eval`.

`multipart/form-data`:

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `order_id` | text | |
| `code` | text | Mã 3 chữ số của thử thách đã dùng khi chụp |
| `gesture` | text | |
| `angle` | text | |
| `description` | text | |
| `images` | file, lặp lại 2–3 lần | |

Response 200: `ClaimResult` thêm trường `latency_ms` (số nguyên, thời gian xử lý trên server).

Lỗi: `unauthorized`, `bad_request`, `order_not_found`, `invalid_image`, `ai_unavailable`, `internal_error`.

### `GET /claims` (P1)

Danh sách khiếu nại cho dashboard, điểm thấp xếp trước.

Query: `verdict` (tùy chọn, một trong 3 kết luận), `limit` (mặc định 50, tối đa 100), `cursor` (từ lần gọi trước).

```json
{
  "items": [
    {
      "claim_id": "clm_7f3a9c2e",
      "order_id": "DH-240117",
      "product": "Cốc sứ men lam 350 ml",
      "verdict": "SUSPECTED_FAKE",
      "score": 24,
      "source": "live",
      "created_at": "2026-11-27T07:05:12.000Z",
      "decision": null
    }
  ],
  "next_cursor": null
}
```

`source`: `live`, `demo` hoặc `eval`. `decision`: `null` hoặc giá trị đã ghi ở `POST /claims/{id}/decision`.

### `GET /claims/{claim_id}` (P1)

Response 200: `ClaimResult` thêm `order_id`, `description`, `source`, `created_at`, `decision`, `decision_note`, `decided_at`.

Lỗi: `claim_not_found`.

### `POST /claims/{claim_id}/decision` (P1)

Request (JSON):

```json
{ "decision": "REFUND", "note": "Ảnh rõ, hoàn tiền" }
```

`decision`: `REFUND`, `REQUEST_MORE_PHOTOS`, `HUMAN_REVIEW` hoặc `REJECT`. `note` tùy chọn, ≤ 300 ký tự. Gọi lại thì ghi đè quyết định cũ.

Response 200:

```json
{ "claim_id": "clm_7f3a9c2e", "decision": "REFUND", "decided_at": "2026-11-27T07:10:00.000Z" }
```

Lỗi: `bad_request`, `claim_not_found`.

### `POST /verify-listing` (P2)

Chưa chốt. Chỉ làm khi FE-07 được duyệt.

## Việc của frontend sau khi gộp v1.1 (FE-02)

- Thêm `claim_id`, `images`, trạng thái `not_applicable` và các mã lỗi mới vào `src/lib/api/types.ts`.
- Cho API giả lập trả thêm `claim_id`, `images` (dùng URL blob của ảnh vừa chụp).
- Hiển thị `not_applicable` là "Không áp dụng", không vẽ thanh điểm.
