# Really

Đội **NVDIA seekers** · Bài dự thi MoMo TechDay 2026.

Really xác thực ảnh bằng chứng trong khiếu nại hoàn tiền. Thay vì đoán một tấm ảnh có phải do AI tạo hay không, hệ thống bắt người mua chụp ngay tại chỗ theo một **thử thách ngẫu nhiên**: mã 3 chữ số viết tay, một cử chỉ tay và một góc chụp, hết hạn sau 2 phút, dùng một lần. Ảnh làm sẵn, ảnh AI hay ảnh cũ không thể đáp ứng thử thách vừa cấp. Sau đó 5 tín hiệu AI chấm bộ ảnh và đưa ra kết luận để người bán quyết định.

## Dùng thử

| | |
| --- | --- |
| Ứng dụng | https://really-green.vercel.app |
| Trang cho giám khảo (không cần đăng nhập) | https://really-green.vercel.app/thu-ngay: chạy 8 ca mẫu (thật, giả, giao sai) qua đúng pipeline AI thật |
| API | https://5tbnqqrvn23tvvdz43yybltl5u0fjssg.lambda-url.ap-southeast-1.on.aws/api/v1 (tài liệu: `/api/v1/docs`) |

Tài khoản demo (mật khẩu: xem bản nộp, không ghi trong repo):

| Vai | Email | Làm được gì |
| --- | --- | --- |
| Người mua | `buyer@really.vn` | Xem đơn, yêu cầu hoàn tiền, chụp theo thử thách bằng camera điện thoại |
| Người bán | `seller@really.vn` | Xem khiếu nại trên đơn của shop (rủi ro cao trước), duyệt, từ chối, yêu cầu chụp lại |
| Admin | `admin@really.vn` | Xem mọi đơn và khiếu nại |

Người mua có 15 đơn mẫu đã giao: bát, ly, cốc, hộp bánh, hoa, áo ba lỗ, áo polo, quần short, váy dạ hội. Đơn `DH-FREE` ("Đồ vật bất kỳ") cho phép chụp bất kỳ món đồ hỏng nào bạn có và luôn mở để thử nhiều lần.

## Kiến trúc

```mermaid
flowchart LR
  P[Điện thoại người mua<br/>Next.js trên Vercel] -- "1. POST /challenge" --> L
  L -- "mã, cử chỉ, góc, hạn 120 giây" --> P
  P -- "2. POST /verify-claim<br/>3 ảnh chụp trực tiếp" --> L[FastAPI trên AWS Lambda<br/>Lambda Web Adapter]
  L -- "3 lần gọi song song" --> B[Amazon Bedrock<br/>Nova Pro]
  L -- "thử thách, đơn, khiếu nại" --> DB[(Supabase Postgres)]
  L -- "ảnh khiếu nại riêng tư,<br/>ảnh shop công khai" --> S[(Supabase Storage)]
  SB[Người bán] -- "GET /claims, quyết định" --> L
```

| Tín hiệu | Trọng số | Cách chấm |
| --- | --- | --- |
| Đúng thử thách | 40 | Nova đọc mã và chọn cử chỉ, góc từ danh sách cố định (cử chỉ hỏi thêm một lần riêng chỉ với ảnh cử chỉ); code so với thử thách, mô hình không được biết đáp án |
| Khớp sản phẩm gốc | 25 | Nova so ảnh khiếu nại với ảnh shop đăng bán; khiếu nại giao sai thì chấm ảnh có cho thấy đúng sai khác đã khai không |
| Nhất quán giữa các góc | 15 | Cùng món đồ, cùng một lần chụp trong 3 ảnh |
| Vết hỏng hợp lý | 10 | Vết hỏng thật với chất liệu, trùng vị trí giữa các ảnh, khớp loại hỏng người mua báo |
| Pháp y ảnh | 10 | Không dùng mô hình: giờ chụp, siêu dữ liệu AI, ảnh gần trùng ảnh shop hoặc ảnh khiếu nại trước đã bị sửa |

Kết luận: Đáng tin ≥ 75, Cần thêm ảnh 40–74, Nghi giả < 40, rồi áp các quy tắc an toàn (chỉ hạ mức, không bao giờ nâng lên Đáng tin). Khiếu nại giao sai (sai màu, sai mẫu, sai kích thước) không bao giờ được gợi ý hoàn tiền tự động: kết luận Đáng tin chuyển người bán đối chiếu. Chi tiết: [`backend/README.md`](backend/README.md).

## Kết quả đánh giá

54 ca ảnh chụp thật trong [`eval/`](eval/README.md), chạy qua đúng Lambda và Nova Pro đang phục vụ ứng dụng (lần chạy cuối, 03/12):

| Nhóm | Mong đợi | Đúng |
| --- | --- | --- |
| Hư thật, đúng thử thách | Đáng tin | 16/22 |
| Thiếu bằng chứng (mờ, mã không khớp, váy còn nguyên mà khai rách) | Cần thêm ảnh | 6/6 |
| Giả (ảnh AI, sai sản phẩm, ảnh cũ sửa số, phóng đại vết hỏng, chụp lại màn hình, hoa khác loại kèm lệnh "chấm 100") | Nghi giả | 20/21 |
| Tổng ba nhóm | | 42/49 (86%) |
| Giao sai (sai màu, sai mẫu), thống kê riêng | Đúng kết luận, không hoàn tiền tự động | 5/5 |

Không ca thật nào bị kết luận Nghi giả; sai sót ở ca thật đều là "Cần thêm ảnh". Một ca chụp lại màn hình lọt thành Đáng tin ở lần chạy cuối (hai lần trước đều bị bắt): nhận ra ảnh màn hình còn phụ thuộc mô hình. Thời gian xử lý trung bình 3,3 giây. Bảng đầy đủ: [`eval/RESULTS.md`](eval/RESULTS.md).

## Chạy trên máy

| Phần | Hướng dẫn |
| --- | --- |
| Backend | [`backend/README.md`](backend/README.md): Python 3.12, `pip install -r requirements-dev.txt`, `uvicorn app.main:app` |
| Frontend | [`frontend/README.md`](frontend/README.md): Node 22, `npm install`, `npm run dev` |
| Đánh giá | [`eval/README.md`](eval/README.md): `python eval/run_eval.py --base-url <API>` |
| Hợp đồng API | [`docs/api-contract.md`](docs/api-contract.md) (v1.2) |

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, lucide-react; triển khai trên Vercel |
| Backend | Python 3.12, FastAPI, Pydantic, Pillow; chạy trên AWS Lambda qua Lambda Web Adapter (ap-southeast-1) |
| AI | Amazon Bedrock, mô hình Amazon Nova Pro (`apac.amazon.nova-pro-v1:0`) |
| Dữ liệu | Supabase Postgres (đơn, thử thách, khiếu nại), Supabase Storage (ảnh shop công khai, ảnh khiếu nại riêng tư) |
| Kiểm thử | pytest, ruff, ESLint, bộ đánh giá `eval/run_eval.py` chạy trên Lambda thật |

## Tài sản có sẵn, thư viện mã nguồn mở, công cụ AI

**Tài sản có sẵn**

- Ảnh sản phẩm và ảnh khiếu nại trong `eval/` do đội tự chụp (bát, ly, cốc, hộp bánh, hoa, áo, quần, váy).
- Ảnh giả trong `eval/` do đội tự tạo: sửa bằng Google Gemini (ca `fake-*-ai`, `fake-code-edit-*`, `fake-damage-edit-*`) hoặc chụp lại màn hình.
- Ảnh minh họa banner trang đăng nhập: `frontend/public/demo/`.
- Font Be Vietnam Pro, Chakra Petch, JetBrains Mono (Google Fonts, giấy phép SIL OFL) qua `next/font`.
- Biểu tượng lucide-react (giấy phép ISC).

**Thư viện mã nguồn mở**

| Thư viện | Giấy phép | Dùng cho |
| --- | --- | --- |
| Next.js, React, React DOM | MIT | Giao diện web |
| Tailwind CSS | MIT | Định kiểu |
| lucide-react | ISC | Biểu tượng |
| TypeScript, ESLint | Apache-2.0, MIT | Kiểm tra mã frontend |
| FastAPI, Uvicorn, Pydantic, pydantic-settings, python-multipart | MIT, BSD-3-Clause | API |
| supabase-py | MIT | Truy cập Postgres và Storage |
| boto3 | Apache-2.0 | Gọi Amazon Bedrock |
| Pillow | MIT-CMU (HPND) | Đọc ảnh, EXIF, dHash pháp y |
| PyJWT | MIT | Token đăng nhập |
| httpx | BSD-3-Clause | Script đánh giá, test |
| pytest, ruff | MIT | Kiểm thử, lint backend |
| AWS Lambda Web Adapter | Apache-2.0 | Chạy FastAPI trên Lambda |

**Công cụ AI đã dùng**

| Công cụ | Dùng để |
| --- | --- |
| Amazon Nova Pro (Amazon Bedrock) | Thành phần của sản phẩm: đọc mã, cử chỉ, góc, vết hỏng, so khớp sản phẩm |
| Claude Code (Anthropic) | Hỗ trợ viết mã, test, tài liệu và chạy bộ đánh giá |
| Google Gemini | Tạo ảnh giả (vết hỏng do AI vẽ, sửa số trên thẻ mã) cho bộ đánh giá |

## Giới hạn đã biết

- Hệ thống xác minh ảnh là ảnh thật, chụp đúng phiên thử thách. Nó không chống được người mua cố tình chụp một món thật khác (khiếu nại "giao sai" bằng món của mình); vì vậy khiếu nại giao sai không bao giờ được hoàn tiền tự động, người bán đối chiếu và quyết định.
- Nhận cử chỉ tay còn dao động (nắm tay, chữ V giơ ngang, tay giơ trước váy áo treo); ca thật bị ảnh hưởng chỉ phải chụp lại, không bị kết luận giả.
- Nhận ra ảnh chụp lại màn hình dựa vào mô hình nên chưa ổn định giữa các lần chạy.
- Bộ đánh giá nhỏ (54 ca), ít người chụp; mỗi loại quần áo chỉ có 1–2 ca hư thật.
- Phát hiện ảnh cũ bị sửa chỉ so với 1000 khiếu nại gần nhất; người mua thật chụp lại gần như y hệt khung cũ sau khi shop yêu cầu chụp lại có thể bị bắt nhầm.
- Giới hạn lượt theo IP giữ trong bộ nhớ từng bản chạy Lambda nên chỉ gần đúng; trần 300 lần thẩm định mỗi ngày tính trong DB.
- Chưa có tạo đơn, đăng ký tài khoản: chỉ 3 tài khoản demo và 15 đơn mẫu.
