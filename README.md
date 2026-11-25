# Thật Không?

Đội **NVDIA seekers** · Bài dự thi MoMo TechDay 2026.

Hệ thống AI xác thực bằng chứng hình ảnh trong khiếu nại hoàn tiền: thay vì đoán ảnh có phải AI tạo hay không, người mua chụp theo một thử thách ngẫu nhiên (mã số, cử chỉ, góc chụp, hết hạn sau 2 phút) mà ảnh làm sẵn không thể đáp ứng.

| Thư mục | Nội dung | Phụ trách |
| --- | --- | --- |
| `frontend/` | Next.js 16 + Tailwind 4, PWA chạy trên điện thoại | A (Frontend) |
| `backend/` | FastAPI + Amazon Bedrock trên AWS Lambda (chưa có) | B (Backend + AI) |
| `eval/` | Bộ dữ liệu và script đánh giá (chưa có) | C (Dữ liệu) |
| `docs/api-contract.md` | Thỏa thuận API giữa frontend và backend | A và B |

Cách chạy frontend: xem [`frontend/README.md`](frontend/README.md).

Quy trình làm việc: mỗi việc có mã (ví dụ `FE-02`), làm trên nhánh riêng, mở Pull Request có người kiểm tra chéo duyệt, CI xanh mới gộp vào `main`.
