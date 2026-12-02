# Thỏa thuận API: Thật Không? (v1.2)

Điểm nối duy nhất giữa frontend và backend. Đổi bất kỳ điều gì ở đây thì sửa tệp này trong PR riêng trước, A và B cùng duyệt. Kiểu dữ liệu phía frontend nằm trong `frontend/src/lib/api/types.ts`; API giả lập trong `frontend/src/lib/api/` phải trả đúng định dạng ở đây.

| Phiên bản | Ngày | Nội dung |
| --- | --- | --- |
| v1 | 25/11/2026 | `/challenge`, `/verify-claim` |
| v1.1 | 27/11/2026 | Bản của B: thêm `claim_id`, `images`, endpoint demo, đánh giá, dashboard |
| Bản của Quân | 27/11/2026 | Nhánh `really_updt_01_FE`: thêm đăng nhập, đơn hàng, quyết định của người bán |
| **v1.2** | 27/11/2026 | Gộp 2 bản trên theo phạm vi đã chốt (mục 7 liệt kê khác biệt) |

## 1. Phạm vi đã chốt

- Có: đăng nhập cho 3 tài khoản demo, xem đơn hàng, tạo đơn tối giản (người bán), thử thách và thẩm định, quyết định của người bán, ca demo cho giám khảo, endpoint đánh giá.
- Không có: đăng ký tài khoản, sửa hoặc xóa đơn (`PATCH`, `DELETE`), thẩm định bất đồng bộ (`202`), đăng xuất phía server.
- Backend chạy trên AWS Lambda ở `ap-southeast-1`, gọi Bedrock bằng role `hackathon-bedrock-lambda`. Không có access key AWS nào trong cấu hình.

## 2. Quy ước chung

- Địa chỉ gốc đã gồm tiền tố: `NEXT_PUBLIC_API_BASE_URL=https://<function-url>/api/v1` (khi chạy trên máy: `http://localhost:8000/api/v1`). Mọi đường dẫn bên dưới tính từ địa chỉ gốc này. Để trống thì frontend dùng API giả lập.
- Dữ liệu trả về luôn là JSON UTF-8, tên trường dạng `snake_case`. Thời gian theo ISO 8601 UTC, ví dụ `2026-11-27T07:04:00.000Z`.
- Chữ hiển thị cho người dùng (`message`, `summary`, `explanation`, `suggested_reply`, `detail`, `note`) bằng tiếng Việt.
- Mọi phản hồi, kể cả lỗi, có header `X-Request-ID`. Lỗi còn có `request_id` trong thân.
- CORS chỉ cho phép domain production và preview của Vercel cùng `http://localhost:3000`; cho phép header `Authorization`, `Content-Type`, `X-Admin-Key`; lộ header `X-Request-ID`, `Retry-After`.
- Frontend chờ tối đa 30 giây cho request thường, 60 giây cho `/verify-claim`; backend cố gắng trả `/verify-claim` trong ≤ 10 giây (p95).

### Xác thực

- `POST /auth/login` trả `access_token`. Frontend gửi `Authorization: Bearer <access_token>` ở mọi request cần đăng nhập. Token hết hạn sau 12 giờ; hết hạn thì trả `unauthorized` (401) và frontend đưa về màn đăng nhập.
- Không dùng cookie. Đăng xuất là frontend xóa token, không gọi server.
- 3 tài khoản demo do backend tạo sẵn (không có đăng ký):

| Vai | Email | Ghi chú |
| --- | --- | --- |
| `buyer` | `buyer@really.vn` | Người mua của mọi đơn mẫu |
| `seller` | `seller@really.vn` | Chủ shop của mọi đơn mẫu |
| `admin` | `admin@really.vn` | Xem được mọi thứ |

Mật khẩu đặt bằng biến môi trường của backend, không ghi trong repo; mật khẩu dùng thử cho giám khảo ghi trong hướng dẫn nộp bài.

### Quyền theo vai

| Endpoint | Không đăng nhập | `buyer` | `seller` | `admin` |
| --- | --- | --- | --- | --- |
| `GET /health`, `GET /demo-cases`, `POST /demo/{case_id}/verify` | Có | Có | Có | Có |
| `GET /auth/me` | – | Có | Có | Có |
| `GET /orders`, `GET /orders/{order_id}` | – | Đơn của mình | Đơn của shop mình | Tất cả |
| `POST /orders` | – | – | Có (shop mình) | Có |
| `POST /challenge`, `POST /verify-claim` | – | Đơn của mình | – | – |
| `GET /claims`, `GET /claims/{claim_id}` | – | Khiếu nại của mình | Khiếu nại trên đơn của shop mình | Tất cả |
| `POST /claims/{claim_id}/decision` | – | – | Đơn của shop mình | Có |
| `POST /eval/verify` | Chỉ với header `X-Admin-Key` đúng | | | |

### Giới hạn ảnh

| Giới hạn | Giá trị |
| --- | --- |
| Số ảnh mỗi lần thẩm định | **Đúng 3**, theo thứ tự cố định ở mục 5 |
| Số ảnh gốc khi tạo đơn | 1–3 |
| Định dạng | JPEG hoặc PNG (kiểm tra cả chữ ký đầu tệp) |
| Dung lượng mỗi ảnh | ≤ 1,5 MB (frontend nén còn ≤ 600 KB, cạnh dài ≤ 1600 px) |
| Tổng dung lượng request | ≤ 5 MB (Lambda giới hạn 6 MB) |

### Giới hạn lượt

| Endpoint | Giới hạn |
| --- | --- |
| `POST /auth/login` | 10 lượt mỗi IP mỗi 15 phút |
| `POST /challenge` | 30 lượt mỗi IP mỗi giờ |
| `POST /verify-claim`, `POST /demo/{case_id}/verify` | 30 lượt mỗi IP mỗi giờ (trần chung 300 lần mỗi ngày) |
| Toàn hệ thống | 300 lượt gọi mô hình mỗi ngày; vượt thì trả `verification_unavailable` |
| `POST /eval/verify` | Không giới hạn theo IP, nhưng tính vào trần 300 lượt/ngày |

Khi trả `rate_limited`, backend gửi kèm header `Retry-After` (giây).

## 3. Định dạng lỗi

```json
{
  "error": {
    "code": "challenge_expired",
    "message": "Thử thách đã hết hạn. Hãy nhận thử thách mới",
    "details": null,
    "request_id": "req_3f9a1c2b7d"
  }
}
```

`details` là `null` hoặc một object, ví dụ `{"field": "images"}` hay `{"resource": "challenge"}`.

| `code` | HTTP | Khi nào | Frontend xử lý |
| --- | --- | --- | --- |
| `invalid_request` | 400 | Thiếu trường, sai kiểu, JSON hỏng | Hiện `message` |
| `unauthorized` | 401 | Thiếu, sai hoặc hết hạn token; sai `X-Admin-Key` | Xóa token, về màn đăng nhập |
| `invalid_credentials` | 401 | Sai email hoặc mật khẩu khi đăng nhập | Hiện `message` tại form |
| `forbidden` | 403 | Đúng người nhưng sai vai hoặc không sở hữu tài nguyên | Hiện `message` |
| `not_found` | 404 | Không có đơn, khiếu nại, ca demo hoặc thử thách (`details.resource` cho biết loại) | Với `challenge`: mời nhận thử thách mới |
| `challenge_replayed` | 409 | Thử thách đã được dùng | Mời nhận thử thách mới |
| `invalid_state_transition` | 409 | Đơn chưa giao, đã hết hạn đổi trả, hoặc khiếu nại đã có quyết định | Hiện `message` |
| `challenge_expired` | 410 | Quá 120 giây (cộng 15 giây trễ tải ảnh) | Mời nhận thử thách mới |
| `file_too_large` | 413 | Một ảnh > 1,5 MB hoặc tổng > 5 MB | Nén lại hoặc chụp lại |
| `validation_error` | 422 | Sai số lượng ảnh, ảnh không phải JPEG/PNG, giá trị ngoài miền | Hiện `message` |
| `rate_limited` | 429 | Vượt giới hạn lượt | Hiện `message`, chờ theo `Retry-After` |
| `internal_error` | 500 | Lỗi khác | Hiện `message`, nút thử lại |
| `verification_unavailable` | 503 | Mô hình lỗi, quá 8 giây, hoặc vượt trần ngày | Hiện `message`, nút thử lại |

## 4. Kiểu dữ liệu dùng chung

### `User`

```json
{
  "id": "usr_buyer_1",
  "email": "buyer@really.vn",
  "name": "Người mua demo",
  "role": "buyer",
  "shop_name": null
}
```

### `Order`

```json
{
  "id": "DH-240117",
  "product": "Cốc sứ men lam 350 ml",
  "description": "Cốc sứ tráng men, có quai",
  "variant": "Màu lam ngọc",
  "quantity": 1,
  "price": 129000,
  "shipping_fee": 0,
  "total_price": 129000,
  "shop": "Gốm Lam Thủy",
  "shop_badge": null,
  "seller_id": "usr_seller_1",
  "buyer_id": "usr_buyer_1",
  "buyer_name": "Người mua demo",
  "status": "delivered",
  "category": "cup",
  "image_url": "https://<supabase>/storage/v1/object/public/product-images/DH-240117/1.jpg",
  "image_urls": ["https://<supabase>/storage/v1/object/public/product-images/DH-240117/1.jpg"],
  "ordered_at": "2026-11-20T03:00:00.000Z",
  "delivered_at": "2026-11-23T03:00:00.000Z",
  "return_deadline": "2026-12-07T03:00:00.000Z",
  "return_issues": ["Vỡ, mẻ", "Nứt men"],
  "can_refund": true
}
```

| Trường | Ghi chú |
| --- | --- |
| `status` | `pending`, `shipping`, `delivered`, `return_review`, `refunded`, `cancelled` |
| `category` | `cup`, `pants`, `shirt`, `powerbank`, `flower`, `headphones` |
| `shop_badge` | `Mall`, `Star Shop` hoặc `null` |
| `image_url` | Ảnh gốc đầu tiên; `image_urls` là toàn bộ 1–3 ảnh gốc |
| `can_refund` | Backend tính: `status` là `delivered` và chưa quá `return_deadline` |

Đơn đặc biệt `DH-FREE` ("Đồ vật bất kỳ") có sẵn cho người mua demo để giám khảo tự chụp vật trên bàn; tín hiệu `product_match` của đơn này là `not_applicable`.

### `Challenge`

```json
{
  "challenge_id": "ch_8f2a1c3b9d0e",
  "code": "472",
  "gesture": "Giơ 2 ngón tay cạnh sản phẩm",
  "angle": "Chụp từ trên xuống",
  "expires_at": "2026-11-27T07:04:00.000Z"
}
```

### `Claim` (kết quả thẩm định)

```json
{
  "claim_id": "clm_7f3a9c2e",
  "claim_type": "damaged",
  "order_id": "DH-240117",
  "buyer_id": "usr_buyer_1",
  "buyer_name": "Người mua demo",
  "description": "Miệng cốc bị mẻ",
  "status": "pending_review",
  "source": "live",
  "submitted_at": "2026-11-27T07:05:12.000Z",
  "verdict": "TRUSTED",
  "score": 91,
  "summary": "Ảnh đáp ứng đúng thử thách và khớp sản phẩm gốc",
  "explanation": "Cả ba ảnh được chụp trong app trước khi thử thách hết hạn…",
  "recommended_action": "REFUND",
  "suggested_reply": "Chào bạn, shop đã xem ảnh và xác nhận…",
  "signals": [
    {
      "id": "challenge",
      "label": "Đúng thử thách",
      "weight": 40,
      "score": 96,
      "status": "pass",
      "detail": "Thấy rõ mã 472 viết tay và 2 ngón tay",
      "regions": [
        { "image_index": 2, "x": 0.12, "y": 0.58, "w": 0.22, "h": 0.14, "note": "Mã 472 trên giấy" }
      ]
    }
  ],
  "evidence": [
    { "image_index": 0, "url": "https://<supabase>/storage/v1/object/sign/claim-images/clm_7f3a9c2e/1.jpg?token=…", "captured_at": "2026-11-27T07:03:10.000Z" }
  ],
  "seller_decision": "pending",
  "seller_note": null,
  "decided_by": null,
  "decided_at": null
}
```

| Trường | Ghi chú |
| --- | --- |
| `status` | `pending_review` (chờ người bán), `approved`, `rejected`, `retake_requested`, `failed` (AI lỗi, xem mục 5) |
| `source` | `live`, `demo` hoặc `eval` |
| `verdict` | `TRUSTED` (≥ 75), `NEED_MORE_EVIDENCE` (40–74), `SUSPECTED_FAKE` (< 40), sau khi áp quy tắc an toàn |
| `score` | Số nguyên 0–100, trung bình có trọng số của `signals` |
| `recommended_action` | `REFUND`, `REQUEST_MORE_PHOTOS`, `HUMAN_REVIEW` (gợi ý của AI) |
| `claim_type` | `damaged` (hỏng: vỡ, nứt, rách, bẩn, héo, móp...) hoặc `wrong_item` (giao sai: sai màu, sai mẫu, sai kích thước, thiếu phụ kiện). Backend suy ra từ `issue` và `description`. Với `wrong_item`, tín hiệu `product_match` đổi nhãn thành "Đúng sai khác đã khai" (ảnh cho thấy đúng sai khác đã khai là điểm cao, giống hệt ảnh shop là điểm thấp), `damage_plausibility` thành "Ảnh rõ phần sai khác"; `recommended_action` không bao giờ là `REFUND` |
| `signals` | Luôn đủ 5 phần tử theo thứ tự: `challenge` (40), `product_match` (25), `angle_consistency` (15), `damage_plausibility` (10), `forensics` (10) |
| `signals[].status` | `pass` (≥ 75), `warn` (40–74), `fail` (< 40), `not_applicable` |
| `signals[].regions` | Có thể vắng. Tọa độ chuẩn hóa 0–1, gốc trên trái, theo ảnh `image_index` |
| `evidence` | 3 phần tử, URL ký hạn 10 phút, cùng thứ tự ảnh gửi lên |
| `seller_decision` | `pending`, `approved`, `rejected`, `retake_requested` |

Quy tắc `not_applicable`: chỉ dùng cho `product_match` của đơn `DH-FREE`. Khi đó `weight` = 0, `score` = 0; 4 tín hiệu còn lại giữ tỷ lệ 40 : 15 : 10 : 10 nhưng quy về tổng 100 (khoảng 53,3 / 20 / 13,3 / 13,3).

Kết quả AI là gợi ý cho người bán, không phải phán quyết. Với `SUSPECTED_FAKE`, giao diện khuyên kiểm tra thủ công.

## 5. Endpoint

### `GET /health`

Không cần đăng nhập. Truy vấn DB để Supabase gói miễn phí không tự tạm dừng; UptimeRobot gọi 5 phút một lần.

```json
{ "status": "ok", "version": "1.2.0", "db": "ok" }
```

DB lỗi thì trả 503 với `"db": "error"`.

### `POST /auth/login`

```json
{ "email": "buyer@really.vn", "password": "<mật khẩu demo>" }
```

Response 200:

```json
{
  "user": { "id": "usr_buyer_1", "email": "buyer@really.vn", "name": "Người mua demo", "role": "buyer", "shop_name": null },
  "access_token": "<token>",
  "token_type": "bearer",
  "expires_at": "2026-11-27T19:00:00.000Z"
}
```

Lỗi: `invalid_request`, `invalid_credentials`, `rate_limited`.

### `GET /auth/me`

Response 200: `User`. Lỗi: `unauthorized`.

### `GET /orders`

Query: `status` (tùy chọn), `q` (tìm theo tên sản phẩm hoặc mã đơn), `page` (mặc định 1), `page_size` (mặc định 20, tối đa 50). Backend tự lọc theo người đang đăng nhập; bỏ qua `buyer_id`, `seller_id` trong query nếu không phải `admin`.

```json
{ "items": [], "total": 0, "page": 1, "page_size": 20, "has_more": false }
```

`items` là mảng `Order`. Lỗi: `unauthorized`.

### `GET /orders/{order_id}`

Response 200: `Order`. Lỗi: `unauthorized`, `forbidden`, `not_found`.

### `POST /orders`

Chỉ `seller` hoặc `admin`. Tạo đơn tối giản để demo; đơn tạo ra ở trạng thái `delivered`, gán cho người mua demo.

`multipart/form-data`:

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `product` | text | Bắt buộc, ≤ 120 ký tự |
| `variant` | text | Tùy chọn |
| `description` | text | Tùy chọn, ≤ 1000 ký tự |
| `category` | text | Một trong 6 giá trị của `Order.category` |
| `price` | số nguyên | VND, > 0 |
| `quantity` | số nguyên | Mặc định 1 |
| `shipping_fee` | số nguyên | Mặc định 0 |
| `return_issues` | text, lặp lại | Tùy chọn |
| `product_images` | file, lặp lại 1–3 lần | Ảnh gốc của shop, dùng cho tín hiệu khớp sản phẩm |

Response 201: `Order`. Lỗi: `unauthorized`, `forbidden`, `invalid_request`, `validation_error`, `file_too_large`.

### `POST /challenge`

Chỉ `buyer`, và đơn phải thuộc người mua đó với `can_refund = true`. Tạo thử thách hạn 120 giây theo giờ server, dùng một lần, lưu trong DB (không lưu trong bộ nhớ Lambda). Thử thách cũ chưa dùng của cùng đơn bị vô hiệu.

Request (JSON):

```json
{ "order_id": "DH-240117" }
```

Response 201: `Challenge`. Lỗi: `unauthorized`, `forbidden`, `not_found`, `invalid_state_transition`, `rate_limited`.

### `POST /verify-claim`

Chỉ `buyer`. Thẩm định ảnh khiếu nại, luôn trả kết quả ngay (không có `202`).

`multipart/form-data`:

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `challenge_id` | text | Lấy từ `/challenge` |
| `order_id` | text | Phải trùng đơn của thử thách |
| `description` | text | Mô tả lỗi, ≤ 1000 ký tự |
| `images` | file, đúng 3 lần | Thứ tự cố định: **[0] cận chỗ hỏng**, **[1] cử chỉ yêu cầu**, **[2] mã viết tay theo góc yêu cầu** |
| `captured_at` | text, đúng 3 lần | ISO 8601, cùng thứ tự với `images` |
| `issue` | text, tùy chọn (≤ 200) | Lý do hoàn người mua chọn (ví dụ "Sai màu"). Backend ghép vào đầu `description` nếu chưa có, dùng để suy ra `claim_type` |

Backend đánh dấu thử thách đã dùng ngay khi request hợp lệ, lưu ảnh riêng tư, tạo khiếu nại và chuyển đơn sang `return_review`. Nếu mô hình lỗi, khiếu nại được lưu với `status = failed`, backend trả `verification_unavailable`, người mua nhận thử thách mới.

Response 200: `Claim`. Lỗi: `unauthorized`, `forbidden`, `not_found`, `challenge_replayed`, `challenge_expired`, `invalid_state_transition`, `validation_error`, `file_too_large`, `rate_limited`, `verification_unavailable`, `internal_error`.

### `GET /demo-cases`

Không cần đăng nhập. Danh sách ca demo cho trang `/thu-ngay`.

```json
[
  {
    "case_id": "demo-coc-that",
    "title": "Cốc mẻ thật",
    "description": "Người mua chụp đúng thử thách 472 trên điện thoại",
    "order_id": "DH-240117",
    "thumbnail_url": "https://<supabase>/storage/v1/object/public/product-images/demo/demo-coc-that.jpg"
  }
]
```

Kết luận kỳ vọng không trả về, để giám khảo tự xem kết quả.

### `POST /demo/{case_id}/verify`

Không cần đăng nhập, không có body. Chạy ca demo qua đúng pipeline thật; mỗi lần gọi là một lần thẩm định mới, lưu khiếu nại với `source = demo` (không đổi trạng thái đơn).

Response 200: `Claim`. Lỗi: `not_found`, `rate_limited`, `verification_unavailable`, `internal_error`.

### `POST /eval/verify`

Chỉ cho script đánh giá (`eval/run_eval.py`), bắt buộc header `X-Admin-Key`. Bỏ qua hạn và quy tắc dùng một lần; lưu khiếu nại với `source = eval`.

`multipart/form-data`: `order_id`, `code`, `gesture`, `angle`, `description`, `issue` (tùy chọn), `images` (đúng 3, cùng thứ tự như `/verify-claim`).

Response 200: `Claim` thêm `latency_ms` (thời gian xử lý trên server). Lỗi: `unauthorized`, `invalid_request`, `not_found`, `validation_error`, `file_too_large`, `verification_unavailable`, `internal_error`.

### `GET /claims`

Query: `status`, `seller_decision`, `order_id`, `source` (đều tùy chọn), `page`, `page_size` (mặc định 20, tối đa 50). Sắp xếp điểm tăng dần (rủi ro cao trước), rồi mới nhất trước. Backend tự lọc theo vai như bảng quyền.

```json
{ "items": [], "total": 0, "page": 1, "page_size": 20, "has_more": false }
```

`items` là mảng `Claim`. Lỗi: `unauthorized`.

### `GET /claims/{claim_id}`

Response 200: `Claim`. Lỗi: `unauthorized`, `forbidden`, `not_found`.

### `POST /claims/{claim_id}/decision`

Chỉ người bán sở hữu đơn hoặc `admin`, và khiếu nại đang `pending_review`.

```json
{ "decision": "approved", "note": "Ảnh rõ, đồng ý hoàn tiền" }
```

| `decision` | Trạng thái khiếu nại | Trạng thái đơn |
| --- | --- | --- |
| `approved` | `approved` | `refunded` |
| `rejected` | `rejected` | `delivered` |
| `retake_requested` | `retake_requested` | `delivered` (người mua nhận thử thách mới) |

`note` tùy chọn, ≤ 300 ký tự. Response 200:

```json
{ "claim": { "claim_id": "clm_7f3a9c2e", "status": "approved", "seller_decision": "approved" }, "order": { "id": "DH-240117", "status": "refunded" } }
```

(`claim` là `Claim` đầy đủ, `order` là `Order` đầy đủ; ví dụ trên rút gọn.)

Lỗi: `unauthorized`, `forbidden`, `not_found`, `invalid_request`, `invalid_state_transition`.

## 6. Biến môi trường

Frontend (`frontend/.env.local`):

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
```

Backend: xem `backend/.env.example`. Gồm CORS, `ADMIN_KEY`, mật khẩu 3 tài khoản demo, khóa ký token, Supabase, `BEDROCK_REGION`, `BEDROCK_MODEL_ID`. **Không có `AWS_ACCESS_KEY_ID` hay `AWS_SECRET_ACCESS_KEY`**: trên Lambda, quyền gọi Bedrock đến từ role `hackathon-bedrock-lambda`.

## 7. Khác biệt của v1.2

### So với v1.1 (bản của B)

| Điểm | v1.1 | v1.2 |
| --- | --- | --- |
| Đường dẫn | `/challenge` | `/api/v1/challenge` (tiền tố nằm trong `NEXT_PUBLIC_API_BASE_URL`) |
| Đăng nhập | Không có | `POST /auth/login`, `GET /auth/me`, token Bearer, 3 tài khoản demo |
| Đơn hàng | Chỉ danh sách cố định | `GET /orders`, `GET /orders/{id}`, `POST /orders` tối giản |
| Số ảnh thẩm định | 2–3 | Đúng 3, thứ tự cố định |
| Dung lượng mỗi ảnh | ≤ 2 MB | ≤ 1,5 MB (để 3 ảnh vẫn dưới 5 MB) |
| Ảnh trong kết quả | `images` (mảng URL) | `evidence` (mảng object `image_index`, `url`, `captured_at`) |
| Kết quả thẩm định | `ClaimResult` | `Claim` (thêm đơn, người mua, trạng thái, quyết định) |
| Định dạng lỗi | `{"error", "message"}` | `{"error": {"code", "message", "details", "request_id"}}` + header `X-Request-ID` |
| Mã lỗi đổi tên | `bad_request`, `challenge_used`, `invalid_image`, `ai_unavailable`, `*_not_found` | `invalid_request`, `challenge_replayed`, `validation_error` hoặc `file_too_large`, `verification_unavailable`, `not_found` |
| Mã lỗi mới | | `invalid_credentials`, `forbidden`, `invalid_state_transition` |
| Quyết định | `REFUND`, `REQUEST_MORE_PHOTOS`, `HUMAN_REVIEW`, `REJECT` | `approved`, `rejected`, `retake_requested` |
| `POST /challenge` trả về | 200 | 201 |

### So với bản của Quân

| Điểm | Bản của Quân | v1.2 |
| --- | --- | --- |
| Đăng ký, đăng xuất | `POST /auth/register`, `POST /auth/logout` | Không có; đăng xuất là xóa token ở frontend |
| Sửa, xóa đơn | `PATCH /orders/{id}` (và frontend gọi `DELETE`) | Không có |
| Tạo đơn | JSON, client gửi `status`, `seller_id`, `buyer_id` | `multipart`, backend tự đặt `delivered`, người bán và người mua demo; có 1–3 ảnh gốc |
| Thẩm định bất đồng bộ | `202` + `poll_url` | Không có, luôn `200` |
| Trạng thái khiếu nại sau thẩm định | `completed` | `pending_review` (khớp kiểu `ClaimStatus` của frontend) |
| `challenge_expired` | Không có trong bảng mã lỗi | Có (410) |
| Endpoint cho giám khảo và đánh giá | Không có | `/demo-cases`, `/demo/{case_id}/verify`, `/eval/verify` |
| `not_applicable` | Không có | Có, cho đơn `DH-FREE` |
| Khóa AWS | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Bỏ; dùng role `hackathon-bedrock-lambda` |
| Dữ liệu mẫu | Tên và địa chỉ giống người thật | Dữ liệu hư cấu |

### Frontend cần sửa theo v1.2 (FE-02)

- `parseApiError` đang đọc `payload.error` như chuỗi; với định dạng mới `payload.error` là object, cần đọc `payload.error.code`, `payload.error.message`, `payload.error.request_id`.
- Thêm `not_applicable` vào `SignalStatus`, hiển thị "Không áp dụng".
- Bỏ gọi `/auth/register`, `/auth/logout`, `PATCH` và `DELETE` đơn ở chế độ API thật (ẩn nút hoặc giữ cho chế độ giả lập).
- `POST /orders` gửi `multipart` với `product_images`, không gửi `status`, `seller_id`, `buyer_id`.
- Giữ thứ tự 3 ảnh khi gửi `/verify-claim`: chỗ hỏng, cử chỉ, mã theo góc.
