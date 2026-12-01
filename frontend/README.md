# Frontend: Thật Không? (REALLY!)

Web app (PWA) chụp xác thực ảnh khiếu nại theo thử thách CAPTCHA ngẫu nhiên, hiển thị 5 tín hiệu thẩm định AI và đồng bộ luồng Người mua / Người bán / Admin.

## Chạy

Cần Node.js 22 trở lên.

```powershell
npm install
npm run dev
```

Mở http://localhost:3000.

## Chuyển giữa Mock mode và API mode thật

- **Mock mode** (`NEXT_PUBLIC_API_BASE_URL` để trống hoặc chưa tạo `.env.local`):
  - Dùng dữ liệu mẫu + lưu trạng thái demo trong `localStorage` qua `src/lib/api/mock.ts` và `src/lib/api/mock-store.ts`.
  - Hiển thị nhãn **API giả lập**, truy cập nhanh tài khoản demo (`buyer@really.vn`, `seller@really.vn`, `admin@really.vn`), chọn kịch bản trả về (`Ảnh thật` / `Thiếu căn cứ` / `Ảnh AI`) và nút **Ảnh demo**.
- **API mode thật** (chép `.env.example` thành `.env.local` và điền `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` rồi chạy lại `npm run dev` hoặc `npm run build`):
  - Tắt hoàn toàn dữ liệu demo trong `localStorage`; toàn bộ đăng nhập (`/auth/login`, `/auth/me`), đơn hàng (`/orders/*`), khiếu nại (`/claims/*`), thử thách (`/challenge`), thẩm định ảnh (`/verify-claim`) và ca demo công khai (`/demo-cases`, `/demo/{case_id}/verify`) đọc trực tiếp từ backend theo Thỏa thuận API v1.2.
  - Dùng Bearer token (`Authorization: Bearer <access_token>`) quản lý qua `src/lib/api/session.ts` (không dùng cookie); đăng xuất xóa token tại client.
  - Thời gian chờ mặc định 30 giây cho request thường và 60 giây cho `/verify-claim`; ảnh upload tự động nén cạnh dài tối đa 1600 px và dưới 600 KB.
  - Trang kết quả hỗ trợ mở lại sau reload theo URL `/khieu-nai/ket-qua?claim=<claim_id>`; trang `/thu-ngay` cho phép giám khảo chạy ca mẫu không cần đăng nhập.

Định dạng thử thách/thẩm định cơ sở: [`../docs/api-contract.md`](../docs/api-contract.md).

## Camera

- Trình duyệt chỉ cho mở camera trên `localhost` hoặc HTTPS.
- Thử trên điện thoại cùng mạng Wi-Fi: chạy `npx next dev --experimental-https`, mở `https://<IP máy>:3000` trên điện thoại và chấp nhận chứng chỉ tự ký.

## Cấu trúc chính

| Đường dẫn | Nội dung |
| --- | --- |
| `src/app/` | Các route (`/` đăng nhập, `/thu-ngay` demo giám khảo công khai, `/don-hang`, `/don-hang/[id]`, `/khieu-nai`, `/khieu-nai/chup`, `/khieu-nai/ket-qua`, `/nguoi-ban`, `/admin`) |
| `src/lib/api/` | `client.ts`, `config.ts`, `session.ts`, `types.ts`, `mappers.ts`, `auth-api.ts`, `orders-api.ts`, `claims-api.ts`, `verification-api.ts`, `demo-api.ts`, `health-api.ts`, `mock.ts`, `mock-store.ts` |
| `src/lib/claim-store.tsx` | Tách UI/session capture state, server state và mock store |
| `src/components/capture/` | Camera, đồng hồ đếm ngược, CAPTCHA slots, ảnh demo |
| `src/components/result/` | Kết luận, ảnh đối chiếu có khoanh vùng, 5 tín hiệu AI |
| `src/components/orders/` | Quản lý và chi tiết đơn hàng Người mua |
| `src/components/merchant/` | Workspace Người bán, tạo đơn, cài đặt lỗi hoàn, duyệt khiếu nại |
| `src/components/admin/` | Điều phối đơn và quản lý khiếu nại toàn sàn |

## Kiểm tra trước khi đẩy code

```powershell
npm run lint
npm run build
```
