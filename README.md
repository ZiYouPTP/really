# Really

Đội **NVDIA seekers** · Bài dự thi MoMo TechDay 2026.

Really xác thực ảnh bằng chứng trong khiếu nại hoàn tiền. Thay vì đoán một tấm ảnh có phải do AI tạo hay không, hệ thống bắt người mua chụp ngay tại chỗ theo một **thử thách ngẫu nhiên**: mã 3 chữ số viết tay, một cử chỉ tay và một góc chụp, hết hạn sau 2 phút, dùng một lần. Ảnh làm sẵn, ảnh AI hay ảnh cũ không thể đáp ứng thử thách vừa cấp. Sau đó 5 tín hiệu AI chấm bộ ảnh và đưa ra kết luận để người bán quyết định.

## Dùng thử

| | |
| --- | --- |
| Ứng dụng | https://really-green.vercel.app |
| Trang cho giám khảo (không cần đăng nhập) | https://really-green.vercel.app/thu-ngay: chạy 6 ca mẫu qua đúng pipeline AI thật |
| API | https://5tbnqqrvn23tvvdz43yybltl5u0fjssg.lambda-url.ap-southeast-1.on.aws/api/v1 (tài liệu: `/api/v1/docs`) |

Tài khoản demo (mật khẩu: xem bản nộp, không ghi trong repo):

| Vai | Email | Làm được gì |
| --- | --- | --- |
| Người mua | `buyer@really.vn` | Xem đơn, yêu cầu hoàn tiền, chụp theo thử thách bằng camera điện thoại |
| Người bán | `seller@really.vn` | Xem khiếu nại trên đơn của shop (rủi ro cao trước), duyệt, từ chối, yêu cầu chụp lại |
| Admin | `admin@really.vn` | Xem mọi đơn và khiếu nại |

Đơn `DH-FREE` ("Đồ vật bất kỳ") cho phép chụp bất kỳ món đồ hỏng nào bạn có.

## Kiến trúc

```mermaid
flowchart LR
  P[Điện thoại người mua<br/>Next.js trên Vercel] -- "1. POST /challenge" --> L
  L -- "mã, cử chỉ, góc, hạn 120 giây" --> P
  P -- "2. POST /verify-claim<br/>3 ảnh chụp trực tiếp" --> L[FastAPI trên AWS Lambda<br/>Lambda Web Adapter]
  L -- "2 lần gọi song song" --> B[Amazon Bedrock<br/>Nova Pro]
  L -- "thử thách, đơn, khiếu nại" --> DB[(Supabase Postgres)]
  L -- "ảnh khiếu nại riêng tư,<br/>ảnh shop công khai" --> S[(Supabase Storage)]
  SB[Người bán] -- "GET /claims, quyết định" --> L
```

| Tín hiệu | Trọng số | Cách chấm |
| --- | --- | --- |
| Đúng thử thách | 40 | Nova đọc mã và chọn cử chỉ, góc từ danh sách cố định; code so với thử thách (mô hình không được biết đáp án) |
| Khớp sản phẩm gốc | 25 | Nova so ảnh khiếu nại với ảnh shop đăng bán |
| Nhất quán giữa các góc | 15 | Cùng món đồ, cùng một lần chụp trong 3 ảnh |
| Vết hỏng hợp lý | 10 | Vết hỏng thật với chất liệu, trùng vị trí giữa các ảnh, khớp loại hỏng người mua báo |
| Pháp y ảnh | 10 | Không dùng mô hình: giờ chụp, siêu dữ liệu AI, ảnh gần trùng ảnh shop hoặc ảnh khiếu nại trước đã bị sửa |

Kết luận: Đáng tin ≥ 75, Cần thêm ảnh 40–74, Nghi giả < 40, rồi áp 6 quy tắc an toàn (chỉ hạ mức, không bao giờ nâng lên Đáng tin). Chi tiết: [`backend/README.md`](backend/README.md).

## Kết quả đánh giá

42 ca ảnh chụp thật trong [`eval/`](eval/README.md), chạy qua đúng Lambda và Nova Pro đang phục vụ ứng dụng:

| Nhóm | Mong đợi | Đúng |
| --- | --- | --- |
| Hư thật, đúng thử thách | Đáng tin | 15/19 |
| Thiếu bằng chứng (mờ, sai cử chỉ, mã không khớp) | Cần thêm ảnh | 5/5 |
| Giả (ảnh AI, sai sản phẩm, ảnh cũ sửa số, phóng đại vết hỏng, chụp lại màn hình) | Nghi giả | 18/18 |
| Tổng | | 38/42 (90%) |

Không ca giả nào được kết luận Đáng tin, không ca thật nào bị kết luận Nghi giả; mọi sai sót đều là "Cần thêm ảnh". Thời gian xử lý trung bình 2,8 giây. Bảng đầy đủ: [`eval/RESULTS.md`](eval/RESULTS.md).

## Chạy trên máy

| Phần | Hướng dẫn |
| --- | --- |
| Backend | [`backend/README.md`](backend/README.md): Python 3.12, `pip install -r requirements-dev.txt`, `uvicorn app.main:app` |
| Frontend | [`frontend/README.md`](frontend/README.md): Node 22, `npm install`, `npm run dev` |
| Đánh giá | [`eval/README.md`](eval/README.md): `python eval/run_eval.py --base-url <API>` |
| Hợp đồng API | [`docs/api-contract.md`](docs/api-contract.md) (v1.2) |

## Giới hạn đã biết

- Hệ thống xác minh ảnh là ảnh thật, chụp đúng phiên thử thách. Nó không chống được người mua cố tình chụp một món thật khác (khiếu nại "giao sai" bằng món của mình); vì vậy khiếu nại giao sai không bao giờ được hoàn tiền tự động, người bán đối chiếu và quyết định.
- Nhận cử chỉ tay còn dao động (dấu OK, chữ V giơ ngang); ca thật bị ảnh hưởng chỉ phải chụp lại, không bị kết luận giả.
- Bộ đánh giá nhỏ (42 ca), chủ yếu một người chụp, cùng một bàn; áo chưa có ca hư thật.
- Phát hiện ảnh cũ bị sửa chỉ so với 1000 khiếu nại gần nhất; người mua thật chụp lại gần như y hệt khung cũ sau khi shop yêu cầu chụp lại có thể bị bắt nhầm.
- Giới hạn lượt theo IP giữ trong bộ nhớ từng bản chạy Lambda nên chỉ gần đúng; trần 300 lần thẩm định mỗi ngày tính trong DB.
- Chưa có tạo đơn, đăng ký tài khoản: chỉ 3 tài khoản demo và 7 đơn mẫu.
