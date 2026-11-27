# Backend: Thật Không?

FastAPI theo [`docs/api-contract.md`](../docs/api-contract.md) (v1.2), chạy trên AWS Lambda ở `ap-southeast-1` qua Lambda Web Adapter. Mọi đường dẫn có tiền tố `/api/v1`. Dữ liệu nằm ở Supabase (Postgres + Storage).

## Trạng thái (BE-04)

| Endpoint | Trạng thái |
| --- | --- |
| `GET /api/v1/health` | Truy vấn DB thật: `db` là `ok`, hoặc trả 503 với `db: "error"` |
| `POST /api/v1/challenge` | Lưu ở bảng `challenges` (trả 201); kiểm tra đơn tồn tại và còn trong hạn khiếu nại; vô hiệu thử thách cũ chưa dùng của cùng đơn |
| `POST /api/v1/verify-claim` | Kiểm tra đúng 3 ảnh; đánh dấu thử thách đã dùng một cách nguyên tử trong DB. Kết quả thẩm định vẫn là **bản stub** (luôn TRUSTED, `evidence[].url` là `null`, chưa lưu khiếu nại); AI-02 và BE-05 thay bằng bản thật |
| Định dạng lỗi | Theo v1.2: `{"error": {"code", "message", "details", "request_id"}}` + header `X-Request-ID` |
| Đăng nhập, đơn hàng, khiếu nại, demo, đánh giá | **Chưa có**. Hiện chưa kiểm tra token: mọi request đều được nhận |

## Tạo CSDL trên Supabase (chạy một lần)

1. Mở project Supabase → **SQL Editor** → **New query**.
2. Dán toàn bộ nội dung [`migrations/001_init.sql`](migrations/001_init.sql) rồi bấm **Run**.
3. Kiểm tra: **Table Editor** có 5 bảng `orders`, `challenges`, `claims`, `claim_signals`, `demo_cases`; bảng `orders` có 7 đơn; **Storage** có 2 bucket `product-images` (công khai) và `claim-images` (riêng tư).

Migration chạy lại được an toàn (bảng dùng `IF NOT EXISTS`, dữ liệu mẫu dùng `ON CONFLICT DO NOTHING`). Các bảng bật Row Level Security và không có policy nào, nên khóa `anon` công khai không đọc được gì; chỉ backend dùng khóa `service_role` truy cập được.

Hạn đổi trả của đơn mẫu là 14 ngày kể từ lúc chạy migration. Muốn gia hạn (ví dụ để giám khảo dùng đến hết 11/12):

```sql
update public.orders set return_deadline = '2026-12-31T16:59:59Z' where buyer_id = 'usr_buyer_1';
```

## Chạy trên máy

Cần Python 3.12.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

Điền `SUPABASE_URL` và `SUPABASE_SERVICE_KEY` (Project Settings → API, khóa `service_role`) vào `.env`. Chưa có Supabase thì đặt `STORE_BACKEND=memory` để chạy thử với dữ liệu trong bộ nhớ (mất khi tắt server).

Mở http://localhost:8000/api/v1/docs để thử API. Frontend trỏ vào backend này bằng `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` trong `frontend/.env.local`.

## Kiểm tra trước khi mở PR

```powershell
.venv\Scripts\ruff check .
.venv\Scripts\ruff format --check .
.venv\Scripts\python -m pytest
```

Test không gọi Supabase thật: `tests/` thay Store bằng `MemoryStore` qua `app.dependency_overrides`.

## Docker

Cùng một image chạy trên máy và trên Lambda:

```powershell
docker build -t that-khong-backend .
docker run --rm -p 8080:8080 --env-file .env that-khong-backend
```

Trên Lambda: tạo function từ image trong ECR, chọn role `hackathon-bedrock-lambda`, bộ nhớ 1024 MB, timeout 30 giây, bật Function URL (xem INF-04 trong kế hoạch). Không đặt `STORE_BACKEND=memory` trên Lambda.

## Biến môi trường

Xem [`.env.example`](.env.example). Không commit `.env` hay giá trị khóa thật.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `app/main.py` | Tạo app, middleware `X-Request-ID`, CORS, đăng ký route và xử lý lỗi |
| `app/config.py` | Đọc biến môi trường |
| `app/errors.py` | `ApiError` và định dạng lỗi v1.2 |
| `app/schemas.py` | Kiểu dữ liệu theo thỏa thuận API |
| `app/api/routes.py` | Các endpoint |
| `app/storage/` | `Store` (giao diện), `SupabaseStore` (thật), `MemoryStore` (test, chạy thử) |
| `app/services/challenges.py` | Tạo và dùng thử thách (hạn 120 giây + 15 giây trễ tải, dùng một lần) |
| `app/services/images.py` | Kiểm tra số lượng, định dạng, dung lượng ảnh |
| `app/services/stub_result.py` | Kết quả thẩm định giả, bỏ ở AI-02 |
| `app/ai/` | Pipeline AI (AI-02 đến AI-05) |
| `migrations/` | SQL tạo bảng, bucket và dữ liệu mẫu |
| `tests/` | pytest |
