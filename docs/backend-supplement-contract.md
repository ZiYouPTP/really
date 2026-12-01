# Hợp đồng API Bổ sung (Đề xuất từ Frontend gửi Backend)

> **Trạng thái (01/12):** backend chỉ làm mục 6 (lọc `buyer_id`, `seller_id`, `q` trên `GET /orders`). `POST /orders` trong v1.2 cũng đã cắt khỏi phạm vi. Các mục còn lại chưa làm: ở chế độ API thật, frontend ẩn nút tạo đơn, tab tài khoản, khôi phục dữ liệu mẫu và chỉnh trạng thái đơn. Nguồn sự thật vẫn là [`api-contract.md`](api-contract.md).

Tài liệu này bổ sung cho **Thỏa thuận API: Thật Không? (v1.2)**.

Trong **v1.2**, phạm vi MVP đã chốt tập trung vào luồng lõi cho 3 tài khoản demo (`POST /auth/login`, `GET /auth/me`, `GET /orders`, `GET /orders/{order_id}`, `POST /orders` tối giản, `POST /challenge`, `POST /verify-claim`, `GET /claims`, `GET /claims/{claim_id}`, `POST /claims/{claim_id}/decision`, `GET /demo-cases`, `POST /demo/{case_id}/verify`, `POST /eval/verify`, `GET /health`).

Hiện tại **Frontend (`really/frontend`) đã xây dựng sẵn giao diện và adapter** cho các tính năng điều phối đơn hàng, quản trị sàn demo và tài khoản người dùng dưới đây. Ở chế độ API thật v1.2, frontend tạm ẩn hoặc chặn gọi server cho các phần này; khi backend triển khai theo hợp đồng bổ sung này, frontend có thể bật lại trực tiếp.

---

## Quy ước chung

Giữ nguyên toàn bộ quy ước trong **v1.2**:
- Đường dẫn tính từ `NEXT_PUBLIC_API_BASE_URL` (gồm tiền tố `/api/v1`).
- JSON UTF-8 `snake_case`, thời gian ISO 8601 UTC.
- Xác thực qua header `Authorization: Bearer <access_token>`.
- Định dạng lỗi thống nhất `{"error": {"code", "message", "details", "request_id"}}` kèm header `X-Request-ID`.

---

## Tóm tắt ưu tiên triển khai

| STT | Endpoint / Thay đổi | Phía FE đang dùng ở | Mức ưu tiên | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | `PATCH /orders/{order_id}` | `/nguoi-ban`, `/admin` | **P1 (Cao)** | Đổi trạng thái đơn & cài đặt `return_issues` |
| 2 | Mở rộng trường tùy chọn trên `POST /orders` | `/admin` (`OrderCreator`) | **P1 (Cao)** | Cho phép `admin` chọn `status`, `buyer_id`, `shop` |
| 3 | `POST /admin/reset-demo` | `/admin`, `/` (Admin reset) | **P1 (Cao cho demo)** | Reset dữ liệu sandbox sạch sau mỗi lượt chấm |
| 4 | Mở rộng metadata trên object `Order` | `/don-hang/[id]` | **P2 (Trung bình)** | `recipient`, `payment_method`, `policies`, `logistics_*` |
| 5 | `DELETE /orders/{order_id}` | `/admin` | **P2 (Trung bình)** | Xóa đơn tạo nhầm hoặc đơn thử nghiệm |
| 6 | Lọc `buyer_id` / `seller_id` cho `admin` + tìm `q` theo shop | `/admin`, `/don-hang` | **P2 (Trung bình)** | Hoàn thiện `GET /orders` |
| 7 | `GET /admin/accounts` | `/admin` (tab Tài khoản & gán đơn) | **P2 (Trung bình)** | Liệt kê danh sách tài khoản không gồm mật khẩu |
| 8 | `POST /auth/register` & `POST /auth/logout` | `/` (tab Tạo tài khoản), Đăng xuất | **P3 (Mở rộng sau)** | Tùy chọn bật qua env flag |

---

## Chi tiết từng bổ sung yêu cầu Backend

### 1. `PATCH /orders/{order_id}` — Cập nhật trạng thái và lỗi hoàn hàng (P1)

**Bối cảnh từ Frontend**: Người bán (`/nguoi-ban`) có tính năng **Cài đặt lỗi hoàn** (`return_issues`) cho từng đơn; Admin Demo (`/admin`) có nút đổi nhanh trạng thái đơn (`pending` → `shipping` → `delivered` / `cancelled`) để điều phối kịch bản cho BTC ngay trên live demo.

- **Quyền**:
  - `seller`: chỉ sửa được đơn thuộc shop mình (`order.seller_id === user.id`), được sửa `return_issues`, `description`, và cập nhật `status` trước khi hoàn tiền (`pending`, `shipping`, `delivered`, `cancelled`).
  - `admin`: sửa được tất cả đơn và mọi `OrderStatus` hợp lệ.
  - `buyer` hoặc không đăng nhập: `403 forbidden` / `401 unauthorized`.
- **Request (`application/json`)** — mọi trường đều tùy chọn (partial update):

```json
{
  "status": "delivered",
  "return_issues": ["Vỡ, mẻ", "Nứt men", "Sai mẫu"],
  "description": "Mô tả cập nhật",
  "logistics_title": "27/11 Đã giao hàng",
  "logistics_note": "Giao thành công qua SPX Express"
}
```

- **Quy tắc server**:
  - Khi `status` đổi sang `"delivered"`: tự động điền `delivered_at` (nếu chưa có) và `return_deadline` (`delivered_at + 15 ngày`).
  - Tính lại `can_refund` (`status === "delivered"` và chưa quá `return_deadline`).
  - Lọc trùng và cắt khoảng trắng cho `return_issues`.
- **Response `200 OK`**: Object `Order` đầy đủ sau cập nhật.
- **Lỗi**: `unauthorized` (401), `forbidden` (403), `not_found` (404), `invalid_request` (400), `validation_error` (422), `invalid_state_transition` (409).

---

### 2. Mở rộng `POST /orders` cho vai `admin` và giả lập kịch bản (P1)

**Bối cảnh từ Frontend**: Trong `OrderCreator` (`/admin` và `/nguoi-ban`), Admin có các mẫu phát hành nhanh (ví dụ đơn `shipping`, `cancelled`, `delivered`), chọn người mua mục tiêu hoặc tên shop. Bản v1.2 hiện cố định `status = delivered`, người bán và người mua demo.

- **Đề xuất mở rộng tương thích ngược với v1.2** (`multipart/form-data` trên `POST /orders`):
  - Giữ nguyên toàn bộ trường bắt buộc/mặc định của v1.2 (nếu không gửi các trường mở rộng, backend xử lý y như v1.2: `status = "delivered"`, gán shop và người mua demo).
  - Thêm các trường form **tùy chọn**:

| Trường | Kiểu | Quyền áp dụng | Mặc định |
| --- | --- | --- | --- |
| `status` | text (`pending` \| `shipping` \| `delivered` \| `return_review` \| `refunded` \| `cancelled`) | `admin` (hoặc `seller` chỉ cho `pending`/`shipping`/`delivered`) | `delivered` |
| `buyer_id` | text (ID user hoặc `"*"` nếu sandbox hỗ trợ đơn dùng chung) | `admin` | ID của `buyer@really.vn` |
| `shop` | text (`<= 80` ký tự) | `admin` | `user.shop_name` |
| `shop_badge` | text (`Mall` \| `Star Shop`) | `admin` | `null` |

- **Response `201 Created`**: Object `Order` đầy đủ.

---

### 3. `POST /admin/reset-demo` — Khôi phục dữ liệu mẫu sandbox (P1)

**Bối cảnh từ Frontend**: Khi nhiều giám khảo/người dùng thử nghiệm liên tục trên bản demo (tạo đơn, gửi khiếu nại, duyệt hoàn tiền), trạng thái các đơn mẫu (`DH-240093`, `DH-240112`, `DH-240117`, `DH-FREE`, `DH-240081`) bị thay đổi hết sang `return_review` hoặc `refunded`. Frontend có sẵn nút **"Đặt lại dữ liệu mẫu"**.

- **Quyền**: Chỉ `admin` (hoặc kèm `X-Admin-Key`).
- **Request**: Body rỗng (hoặc `{ "include_demo_claims": false }`).
- **Hành vi**: Đưa các đơn seed và danh sách `claims` (`source = live`) về trạng thái chuẩn ban đầu; có thể giữ lại hoặc xóa `claims` phát sinh trong phiên demo tùy tham số. Không làm mất 3 tài khoản demo (`buyer`, `seller`, `admin`).
- **Response `200 OK`**:

```json
{
  "reset_at": "2026-11-28T08:00:00.000Z",
  "orders_restored": 7,
  "claims_cleared": 3
}
```

- **Lỗi**: `unauthorized` (401), `forbidden` (403).

---

### 4. Mở rộng trường metadata trên object `Order` (P2)

**Bối cảnh từ Frontend**: Trang chi tiết đơn hàng `/don-hang/[id]` (`OrderDetailScreen`) đang hỗ trợ hiển thị thông tin vận chuyển, người nhận, phương thức thanh toán và nhãn chính sách shop. Hiện v1.2 chưa trả về các trường này nên frontend phải ẩn khối tương ứng ở API mode.

- **Đề xuất thêm các trường tùy chọn (nullable) vào `Order` trả về từ backend**:

```json
{
  "logistics_title": "22/11 Đã giao hàng",
  "logistics_note": "Giao thành công qua đơn vị SPX Express",
  "payment_method": "MoMo",
  "policies": ["Đổi ý", "Trả hàng miễn phí"],
  "recipient": {
    "name": "Người mua demo",
    "phone": "(+84) 90*****12",
    "address": "Khu thử nghiệm REALLY Sandbox, TP. HCM"
  }
}
```

> Lưu ý: theo quy ước dữ liệu hư cấu của v1.2, các thông tin người nhận mẫu nên dùng địa chỉ/số điện thoại ẩn danh hoặc hư cấu.

---

### 5. `DELETE /orders/{order_id}` — Xóa đơn hàng thử nghiệm (P2)

**Bối cảnh từ Frontend**: Admin Workspace (`/admin`) hỗ trợ nút xóa từng đơn hàng thử nghiệm hoặc đơn tạo nhầm. Frontend đã có adapter `deleteOrderApi` nhưng đang khóa ở API mode theo v1.2.

- **Quyền**: Chỉ `admin` (hoặc `seller` nếu đơn thuộc shop mình và chưa phát sinh khiếu nại).
- **Hành vi**:
  - Nếu đơn đang có `Claim` chưa xử lý hoặc tùy chính sách DB có thể trả `409 invalid_state_transition` (hoặc xóa cascade trên sandbox với `admin`).
- **Response `204 No Content`** (không có body).
- **Lỗi**: `unauthorized` (401), `forbidden` (403), `not_found` (404), `invalid_state_transition` (409).

---

### 6. Lọc nâng cao trên `GET /orders` (P2)

**Bối cảnh từ Frontend**:
- v1.2 mục 5 ghi: *"bỏ qua `buyer_id`, `seller_id` trong query nếu không phải `admin`"*. Frontend đề xuất chuẩn hóa hành vi khi người gọi **là `admin`**:
  - Hỗ trợ query `?buyer_id=<user_id>` và `?seller_id=<user_id>` cho `admin` để đối soát dữ liệu từng bên.
- Tham số tìm kiếm `q`: ngoài tìm theo tên sản phẩm (`product`) và mã đơn (`id`), cho phép backend tìm thêm trên tên shop (`shop`) và phân loại (`variant`) giống thanh tìm kiếm của frontend.

---

### 7. `GET /admin/accounts` — Danh sách tài khoản cho trang Admin (P2)

**Bối cảnh từ Frontend**: Trang `/admin` có tab **Tài khoản hệ thống** hiển thị danh sách người mua/người bán đang có trên hệ thống và dùng để chọn người mua khi tạo đơn giả lập.

- **Quyền**: Chỉ `admin`.
- **Response `200 OK`**:

```json
{
  "items": [
    {
      "id": "usr_buyer_1",
      "email": "buyer@really.vn",
      "name": "Người mua demo",
      "role": "buyer",
      "shop_name": null
    }
  ],
  "total": 3
}
```

- **Yêu cầu bảo mật**: Tuyệt đối không trả `password` hay `password_hash`.

---

### 8. `POST /auth/register` & `POST /auth/logout` — Quản lý vòng đời phiên đầy đủ (P3 — Sau demo)

**Bối cảnh từ Frontend**: Form đăng nhập `/` đã có giao diện **Tạo tài khoản** (`name`, `email`, `password`, `role: buyer | seller`, `shop_name`) và nút **Đăng xuất** gọi `logout()`. Trong v1.2, tab tạo tài khoản bị ẩn ở API mode và `logout` chỉ xóa token trên trình duyệt.

#### 8a. `POST /auth/register` (Công khai khi bật cờ cho phép đăng ký)
- **Request (`application/json`)**:
```json
{
  "name": "Trần Minh Anh",
  "email": "minhanh@example.com",
  "password": "<ít nhất 6 ký tự>",
  "role": "buyer",
  "shop_name": null
}
```
  - Lưu ý bảo mật: Endpoint công khai **chỉ được phép** tạo role `"buyer"` hoặc `"seller"`; nếu client gửi `"admin"` phải trả `403 forbidden` hoặc `422 validation_error`.
- **Response `201 Created`**: Cùng định dạng với `POST /auth/login` (`{ user, access_token, token_type: "bearer", expires_at }`).
- **Lỗi**: `invalid_request` (400), `validation_error` (422), `email_taken` (409), `rate_limited` (429).

#### 8b. `POST /auth/logout`
- **Quyền**: Đã đăng nhập (`Bearer`).
- **Hành vi**: Đưa token hiện tại vào blacklist/revocation table cho đến thời điểm `expires_at` để ngăn tái sử dụng token nếu bị lộ trước 12 giờ.
- **Response `204 No Content`**.

---

## Trạng thái sẵn sàng bên Frontend

Toàn bộ phần tương thích với **v1.2** đã được Frontend cập nhật hoàn chỉnh (đọc lỗi object `error.code/message/details/request_id`, `Retry-After`, `410 challenge_expired`, `409 challenge_replayed`, `not_applicable` cho `DH-FREE`, `POST /orders` multipart `1–3 product_images` nén dưới 600 KB, Bearer auth không cookie, timeout 60s cho thẩm định, và trang công khai `/thu-ngay` cho `/demo-cases` + `/demo/{case_id}/verify`). Khi Backend bổ sung các mục P1–P3 ở trên, hai team chỉ cần đối chiếu lại schema trong file này và bật cờ giao diện tương ứng bên Frontend.
