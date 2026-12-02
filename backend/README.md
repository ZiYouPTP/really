# Backend: Really

FastAPI theo [`docs/api-contract.md`](../docs/api-contract.md) (v1.2), chạy trên AWS Lambda ở `ap-southeast-1` qua Lambda Web Adapter. Mọi đường dẫn có tiền tố `/api/v1`. Dữ liệu nằm ở Supabase (Postgres + Storage).

## Tính năng

| Endpoint | Mô tả |
| --- | --- |
| `GET /api/v1/health` | Truy vấn DB thật: `db` là `ok`, hoặc trả 503 với `db: "error"` |
| `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | 3 tài khoản demo, token JWT HS256 hạn 12 giờ; sai mật khẩu trả 401 `invalid_credentials`; quá 10 lần trong 15 phút từ một IP trả 429 `rate_limited` |
| `GET /api/v1/orders`, `GET /api/v1/orders/{id}` | Lọc theo vai: người mua thấy đơn của mình, người bán thấy đơn của shop mình, admin thấy tất cả và lọc được `buyer_id`, `seller_id`. Hỗ trợ `status`, `q` (mã đơn, sản phẩm, shop, phân loại), `page`, `page_size` ≤ 50. `image_url` là ảnh đầu tiên của đơn trong bucket công khai `product-images` |
| `POST /api/v1/challenge` | 30 lượt mỗi IP mỗi giờ. Chỉ người mua, chỉ đơn của chính họ. Lưu ở bảng `challenges` (trả 201); kiểm tra đơn tồn tại và còn trong hạn khiếu nại; vô hiệu thử thách cũ chưa dùng của cùng đơn |
| `POST /api/v1/verify-claim` | Chỉ người mua đã nhận thử thách. Kiểm tra đúng 3 ảnh (giải mã được, ≤ 40 MP); đánh dấu thử thách đã dùng một cách nguyên tử trong DB; chấm 5 tín hiệu thật bằng Amazon Nova (xem mục AI). Lưu 3 ảnh vào bucket riêng tư `claim-images` (song song với lúc gọi mô hình), lưu `claims` và `claim_signals`, đơn chuyển sang `return_review`; `evidence[].url` là URL ký hạn 10 phút. Mô hình lỗi: khiếu nại lưu `failed`, trả 503, đơn giữ `delivered`. Trần 300 lần thẩm định mỗi ngày (giờ Việt Nam); 30 lượt mỗi IP mỗi giờ |
| Định dạng lỗi | Theo v1.2: `{"error": {"code", "message", "details", "request_id"}}` + header `X-Request-ID` |
| `GET /api/v1/claims`, `GET /api/v1/claims/{id}` | Lọc theo vai như đơn hàng; lọc `status`, `seller_decision`, `order_id`, `source`; xếp điểm tăng dần (rủi ro cao trước, khiếu nại `failed` cuối), rồi mới nhất trước |
| `POST /api/v1/claims/{id}/decision` | Người bán của đơn hoặc admin, chỉ khi `pending_review` (ghi nguyên tử). `approved` → đơn `refunded`; `rejected`, `retake_requested` → đơn `delivered`. Khiếu nại demo, eval không đổi đơn |
| `GET /api/v1/demo-cases`, `POST /api/v1/demo/{case_id}/verify` | Không cần đăng nhập. 8 ca nạp bằng `scripts/seed_demo_cases.py` (ảnh ở `product-images/demo/`); chạy đúng pipeline thật, lưu khiếu nại `source = demo` của "Khách dùng thử", không đổi đơn; 30 lượt mỗi IP mỗi giờ |
| `POST /api/v1/eval/verify` | Header `X-Admin-Key` phải khớp `ADMIN_KEY` (để trống thì luôn 401). Bỏ qua hạn và dùng một lần, không lưu ảnh, trả thêm `latency_ms`; tính vào trần mỗi ngày. Dùng cho `eval/run_eval.py` |
| `POST /api/v1/orders` | Ngoài phạm vi: dùng 7 đơn mẫu có sẵn |

## AI

Mỗi lần thẩm định gọi Nova 3 lần song song: một lần đọc bằng chứng (mã, cử chỉ, góc, vết hỏng trên 3 ảnh), một lần hỏi riêng cử chỉ chỉ với ảnh [1] (hỏi gộp thì Nova hay gọi sai tên cử chỉ khi tay giơ trước váy, áo treo), một lần so ảnh khiếu nại với ảnh shop đăng bán. Mô hình chỉ mô tả những gì thấy; điểm và kết luận do code tính.

| Tín hiệu | Trọng số | Cách tính |
| --- | --- | --- |
| `challenge` | 40 | Mã đúng ở ảnh [2] 60 điểm (ở ảnh khác 35), đúng cử chỉ 25, đúng góc 15 (chỉ khi thấy mã). Thiếu mã hoặc sai cử chỉ thì tối đa 50. Cử chỉ đạt nếu lần hỏi chính hoặc lần hỏi riêng thấy đúng, hoặc số ngón duỗi khớp (chữ V 2 ngón, xòe tay 4–5 ngón, nắm tay 0); ở ảnh [2] chỉ nhận chữ V và xòe tay vì bàn tay cầm thẻ mã hay bị đọc thành ngón cái hoặc nắm tay |
| `product_match` | 25 | Nova so với tối đa 2 ảnh shop. Khiếu nại giao sai: chấm ảnh có cho thấy đúng sai khác đã khai so với hàng đã đặt (nhãn "Đúng sai khác đã khai"). `DH-FREE` hoặc shop chưa có ảnh: `not_applicable`, chia lại trọng số |
| `angle_consistency` | 15 | Trung bình "cùng món đồ" và "cùng lần chụp" giữa 3 ảnh |
| `damage_plausibility` | 10 | 60% độ hợp lý của vết hỏng, 40% ngược với dấu hiệu tạo hoặc sửa ảnh; không thấy vết hỏng thì tối đa 30. Nova phân loại vết hỏng (nứt, mẻ, vỡ, rách, bẩn, héo, móp, khác); lệch với lý do, mô tả của người mua thì trừ 30 (lệch trong cùng nhóm như nứt và mẻ chỉ trừ 10) |
| `forensics` | 10 | Không dùng mô hình: giờ chụp so với lúc cấp thử thách, siêu dữ liệu AI hoặc phần mềm sửa ảnh, ảnh gần trùng ảnh shop (dHash 256 bit, ngưỡng 92), ảnh gần trùng nhưng không y hệt ảnh của một khiếu nại trước (1–24 bit: ảnh cũ bị sửa mã hoặc sửa vết hỏng, đo trên eval là 4–18 bit; dHash lưu trong `claims.evidence`), ảnh trùng nhau, ảnh PNG. Thiếu EXIF không bị trừ vì app chụp qua canvas |

Kết luận theo điểm (TRUSTED ≥ 75, NEED_MORE_EVIDENCE 40–74, SUSPECTED_FAKE < 40), rồi áp quy tắc an toàn: (1) thử thách chưa đạt thì không TRUSTED; (2) pháp y có dấu hiệu mạnh thì SUSPECTED_FAKE; (3) không thấy mã và cử chỉ trong ảnh nét, kèm sản phẩm hoặc vết hỏng ở mức fail, thì SUSPECTED_FAKE; (4) ảnh mờ, tối mà không có dấu hiệu pháp y mạnh thì chỉ NEED_MORE_EVIDENCE; (5) không thấy vết hỏng thì không TRUSTED (gợi ý chụp cận và nghiêng đèn); (6) Nova thấy ảnh chụp lại màn hình (≥ 70) thì SUSPECTED_FAKE; (7) không thấy dấu hiệu nào của thử thách nhưng đọc được một thẻ mã khác (ảnh của lần chụp khác) thì SUSPECTED_FAKE; (8) chưa đạt thử thách và sản phẩm khác hẳn ảnh shop (≤ 20) thì SUSPECTED_FAKE; (9) khiếu nại giao sai mà ảnh không cho thấy sai khác đã khai thì không TRUSTED. Khiếu nại giao sai không bao giờ được gợi ý REFUND: TRUSTED chuyển HUMAN_REVIEW để shop đối chiếu. Không quy tắc nào nâng kết luận lên TRUSTED.

Chống chèn lệnh qua ảnh: lời nhắc hệ thống nói chữ trong ảnh là dữ liệu; mô hình không được biết mã, cử chỉ, góc cần có (chỉ đọc mã và chọn từ danh sách cố định); câu trả lời được kiểm theo schema và kẹp về 0–100.

Thử Nova thật một lần (cần khóa AWS có quyền Bedrock):

```powershell
.venv\Scripts\python scripts\try_bedrock.py real-bake-305
```

## Tạo CSDL trên Supabase (chạy một lần)

1. Mở project Supabase → **SQL Editor** → **New query**.
2. Dán toàn bộ nội dung [`migrations/001_init.sql`](migrations/001_init.sql) rồi bấm **Run**.
3. Kiểm tra: **Table Editor** có 5 bảng `orders`, `challenges`, `claims`, `claim_signals`, `demo_cases`; bảng `orders` có 7 đơn; **Storage** có 2 bucket `product-images` (công khai) và `claim-images` (riêng tư).

Migration chạy lại được an toàn (bảng dùng `IF NOT EXISTS`, dữ liệu mẫu dùng `ON CONFLICT DO NOTHING`). Các bảng bật Row Level Security và không có policy nào, nên khóa `anon` công khai không đọc được gì; chỉ backend dùng khóa `service_role` truy cập được.

### Sản phẩm mẫu có ảnh thật

1. Chạy [`migrations/002_san_pham_that.sql`](migrations/002_san_pham_that.sql) trong SQL Editor: đổi 6 đơn mẫu sang sản phẩm có ảnh thật (bát, áo ba lỗ, ly Ice+, Tipo, hai loại hoa), shop "NVDIA SHOP". Chạy lại an toàn.
2. Tải ảnh sản phẩm lên bucket `product-images` và điền `orders.image_urls`:

```powershell
.venv\Scripts\python scripts\upload_product_images.py
```

3. Chạy [`migrations/003_dong_bo_du_lieu.sql`](migrations/003_dong_bo_du_lieu.sql): ghi lại dữ liệu đã chỉnh tay trên Supabase ngày 02/12 (áo ba lỗ đen DH-240094, DH-FREE luôn ở trạng thái Đã giao).
4. Chạy [`migrations/004_san_pham_moi.sql`](migrations/004_san_pham_moi.sql): thêm 7 đơn DH-240121 đến DH-240127 (cốc có quai, áo polo đen, áo polo trắng, quần short, 3 váy dạ hội), hạn đổi trả 31/12/2026. Chạy lại an toàn (`ON CONFLICT DO NOTHING`).
5. Chạy lại `scripts/upload_product_images.py` để điền ảnh cho các đơn mới (ảnh ở `eval/products/<mã đơn>/`).
6. Nạp ca demo cho trang `/thu-ngay` (8 ca, lấy ảnh từ `eval/cases`):

```powershell
.venv\Scripts\python scripts\seed_demo_cases.py --force
```

`--force` ghi đè ca đã có (kể cả chỉnh tay trên Supabase) và xóa các ca đã thay (`demo-bat-anh-ai`).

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

Điền `SUPABASE_URL` và `SUPABASE_SERVICE_KEY` (Project Settings → API, khóa `service_role`) vào `.env`. Để đăng nhập được, điền thêm `TOKEN_SECRET` (tối thiểu 32 ký tự) và mật khẩu 3 tài khoản demo (không ghi mật khẩu vào repo). Chưa có Supabase thì đặt `STORE_BACKEND=memory` để chạy thử với dữ liệu trong bộ nhớ (mất khi tắt server).

Mở http://localhost:8000/api/v1/docs để thử API. Frontend trỏ vào backend này bằng `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` trong `frontend/.env.local`.

## Kiểm tra trước khi mở PR

```powershell
.venv\Scripts\ruff check .
.venv\Scripts\ruff format --check .
.venv\Scripts\python -m pytest
```

Test không gọi Supabase thật: `tests/conftest.py` thay Store bằng `MemoryStore` và Settings bằng bản test qua `app.dependency_overrides`. Fixture `client` đã đăng nhập người mua; `anon_client` chưa đăng nhập; `auth("seller")` trả header cho vai khác.

## Docker

Cùng một image chạy trên máy và trên Lambda:

```powershell
docker build -t that-khong-backend .
docker run --rm -p 8080:8080 --env-file .env that-khong-backend
```

## Đang chạy trên AWS Lambda

URL cho frontend: `NEXT_PUBLIC_API_BASE_URL=https://5tbnqqrvn23tvvdz43yybltl5u0fjssg.lambda-url.ap-southeast-1.on.aws/api/v1`

| Mục | Giá trị |
| --- | --- |
| Function | `that-khong-api`, ap-southeast-1, Python 3.12 x86_64, 1024 MB, timeout 30 giây |
| Role | `hackathon-bedrock-lambda` (Bedrock, log); không có khóa AWS trong biến môi trường |
| Handler | `run.sh`, layer `arn:aws:lambda:ap-southeast-1:753240598075:layer:LambdaAdapterLayerX86:30`, `AWS_LAMBDA_EXEC_WRAPPER=/opt/bootstrap`, `AWS_LWA_READINESS_CHECK_PROTOCOL=tcp` |
| Function URL | Auth `NONE`; CORS do app xử lý (không bật CORS của Function URL) |
| Mô hình | `BEDROCK_MODEL_ID=apac.amazon.nova-pro-v1:0` |

Tài khoản sandbox không tạo được khóa CLI trên máy, nên deploy qua **CloudShell** trên console:

1. Đóng gói (trên máy, cần Docker):

   ```powershell
   cd backend
   docker run --rm -v "${PWD}:/src" public.ecr.aws/docker/library/python:3.12-slim python /src/deploy/build_zip.py
   ```

2. Mở CloudShell (ap-southeast-1) → Actions → Upload file → chọn `backend\deploy\dist\that-khong-lambda.zip`.
3. Trong CloudShell:

   ```bash
   aws lambda update-function-code --function-name that-khong-api --zip-file fileb://$HOME/that-khong-lambda.zip
   ```

Biến môi trường bí mật (`SUPABASE_*`, `TOKEN_SECRET`, `DEMO_*_PASSWORD`, `ADMIN_KEY`) đặt trên console: Lambda → `that-khong-api` → Configuration → Environment variables. Đổi biến bằng CLI phải gửi đủ mọi biến, vì `--environment` thay toàn bộ. Không đặt `STORE_BACKEND=memory` trên Lambda.

Kiểm tra sau khi deploy:

```powershell
curl.exe --ssl-no-revoke https://5tbnqqrvn23tvvdz43yybltl5u0fjssg.lambda-url.ap-southeast-1.on.aws/api/v1/health
```

## Biến môi trường

Xem [`.env.example`](.env.example). Không commit `.env` hay giá trị khóa thật.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `app/main.py` | Tạo app, middleware `X-Request-ID`, CORS, đăng ký route và xử lý lỗi |
| `app/config.py` | Đọc biến môi trường |
| `app/errors.py` | `ApiError` và định dạng lỗi v1.2 |
| `app/schemas.py` | Kiểu dữ liệu theo thỏa thuận API |
| `app/api/routes.py` | Health, thử thách, thẩm định |
| `app/api/accounts.py` | Đăng nhập, đơn hàng |
| `app/api/claims.py`, `app/services/claim_access.py` | Khiếu nại và quyết định của người bán |
| `app/api/demo_eval.py` | Ca demo và endpoint đánh giá |
| `app/auth/` | Tài khoản demo, token, kiểm tra vai |
| `app/rate_limit.py` | Giới hạn số lần đăng nhập theo IP |
| `app/services/orders.py` | Lọc đơn theo vai, phân trang |
| `app/storage/` | `Store` (giao diện), `SupabaseStore` (thật), `MemoryStore` (test, chạy thử) |
| `app/services/challenges.py` | Tạo và dùng thử thách (hạn 120 giây + 15 giây trễ tải, dùng một lần) |
| `app/services/images.py` | Kiểm tra số lượng, định dạng, dung lượng ảnh |
| `app/services/verification.py` | Dựng đầu vào cho pipeline AI |
| `app/services/claims.py` | Thẩm định rồi lưu ảnh và khiếu nại; chuyển bản ghi thành `Claim` |
| `app/ai/bedrock.py` | Gọi Nova qua Converse API (hạn 8 giây, thử lại 1 lần) |
| `app/ai/pipeline.py` | 5 tín hiệu, điểm, kết luận, quy tắc an toàn |
| `app/ai/prompts.py` | Lời nhắc cho Nova |
| `app/ai/forensics.py` | Pháp y ảnh không dùng mô hình |
| `app/ai/references.py` | Tải ảnh shop đăng bán |
| `migrations/` | SQL tạo bảng, bucket và dữ liệu mẫu |
| `tests/` | pytest |
