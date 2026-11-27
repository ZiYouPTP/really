# Backend: Thật Không?

FastAPI theo [`docs/api-contract.md`](../docs/api-contract.md), chạy trên AWS Lambda ở `ap-southeast-1` qua Lambda Web Adapter.

## Trạng thái (BE-02)

| Endpoint | Trạng thái |
| --- | --- |
| `GET /health` | Chạy; `db` luôn là `skipped` cho đến BE-03 |
| `POST /challenge` | Chạy thật nhưng lưu trong bộ nhớ một tiến trình; BE-04 chuyển sang Supabase |
| `POST /verify-claim` | Kiểm tra thử thách và ảnh thật; kết quả thẩm định là **bản stub** luôn trả TRUSTED, `images` rỗng; AI-02 thay bằng mô hình thật |
| Endpoint còn lại trong thỏa thuận v1.1 | Chưa có (BE-06, BE-07) |

## Chạy trên máy

Cần Python 3.12.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

Mở http://localhost:8000/docs để thử API. Frontend trỏ vào backend này bằng `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` trong `frontend/.env.local`.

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
