# Backend: Thật Không?

FastAPI theo [`docs/api-contract.md`](../docs/api-contract.md) (v1.2), chạy trên AWS Lambda ở `ap-southeast-1` qua Lambda Web Adapter. Mọi đường dẫn có tiền tố `/api/v1`.

## Trạng thái (BE-02 theo v1.2)

| Endpoint | Trạng thái |
| --- | --- |
| `GET /api/v1/health` | Chạy; `db` luôn là `skipped` cho đến BE-03 |
| `POST /api/v1/challenge` | Chạy thật (trả 201), vô hiệu thử thách cũ của cùng đơn; lưu trong bộ nhớ một tiến trình, BE-04 chuyển sang Supabase |
| `POST /api/v1/verify-claim` | Kiểm tra thử thách và đúng 3 ảnh thật; kết quả là **bản stub** luôn trả TRUSTED, `evidence[].url` là `null` cho đến BE-03; AI-02 thay bằng mô hình thật |
| Định dạng lỗi | Đã theo v1.2: `{"error": {"code", "message", "details", "request_id"}}` + header `X-Request-ID` |
| Đăng nhập, đơn hàng, khiếu nại, demo, đánh giá | **Chưa có**. Hiện chưa kiểm tra token: mọi request đều được nhận |

## Chạy trên máy

Cần Python 3.12.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

Mở http://localhost:8000/api/v1/docs để thử API. Frontend trỏ vào backend này bằng `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` trong `frontend/.env.local`.

## Kiểm tra trước khi mở PR

```powershell
.venv\Scripts\ruff check .
.venv\Scripts\ruff format --check .
.venv\Scripts\python -m pytest
```

## Docker

Cùng một image chạy trên máy và trên Lambda:

```powershell
docker build -t that-khong-backend .
docker run --rm -p 8080:8080 --env-file .env that-khong-backend
```

Trên Lambda: tạo function từ image trong ECR, chọn role `hackathon-bedrock-lambda`, bộ nhớ 1024 MB, timeout 30 giây, bật Function URL (xem INF-04 trong kế hoạch).

## Biến môi trường

Xem [`.env.example`](.env.example). Không commit `.env` hay giá trị khóa thật.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `app/main.py` | Tạo app, CORS, đăng ký route và xử lý lỗi |
| `app/config.py` | Đọc biến môi trường |
| `app/errors.py` | `ApiError` và định dạng lỗi `{"error", "message"}` |
| `app/schemas.py` | Kiểu dữ liệu theo thỏa thuận API |
| `app/api/routes.py` | Các endpoint |
| `app/services/challenges.py` | Tạo và kiểm tra thử thách (hạn 120 giây + 15 giây trễ tải, dùng một lần) |
| `app/services/images.py` | Kiểm tra số lượng, định dạng, dung lượng ảnh |
| `app/services/stub_result.py` | Kết quả thẩm định giả, bỏ ở AI-02 |
| `app/ai/` | Pipeline AI (AI-02 đến AI-05) |
| `tests/` | pytest |
