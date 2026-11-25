# Cấu trúc thư mục

- `frontend/src/app/`: các trang (`/`, `/khieu-nai`, `/khieu-nai/chup`, `/khieu-nai/ket-qua`; sắp có `/thu-ngay`, `/van-hanh`).
- `frontend/src/components/capture/`: camera, đồng hồ đếm ngược, ảnh demo.
- `frontend/src/components/result/`: kết luận, ảnh khoanh vùng, danh sách tín hiệu.
- `frontend/src/components/ui/`: nút, góc ngắm, tiêu đề trang.
- `frontend/src/lib/api/`: kiểu dữ liệu, gọi API, API giả lập.
- `frontend/src/lib/claim-store.tsx`: trạng thái khiếu nại dùng chung.
- `backend/app/api`, `backend/app/services`, `backend/app/ai`, `backend/migrations`, `backend/tests` (sẽ tạo ở BE-02, BE-03).
- `eval/cases/<case_id>/meta.json`, `eval/run_eval.py`, `eval/report.md` (sẽ tạo ở DATA-02 đến DATA-05).
- `docs/`: `api-contract.md`, `ai-model-choice.md`, `test-devices.md`, `test-run.md`.

Mã việc lấy từ kế hoạch triển khai của đội (FE-xx, BE-xx, AI-xx, DATA-xx, INF-xx, SUB-xx). Nhánh đặt tên `<mã>-<mô-tả-ngắn>`.
