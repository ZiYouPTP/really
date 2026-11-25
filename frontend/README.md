# Frontend: Thật Không?

Web app (PWA) chụp xác thực ảnh khiếu nại và hiển thị kết quả thẩm định.

## Chạy

Cần Node.js 22 trở lên.

```powershell
npm install
npm run dev
```

Mở http://localhost:3000.

## API thật hay giả lập

- Không có file `.env.local`, hoặc `NEXT_PUBLIC_API_BASE_URL` để trống: dùng API giả lập trong `src/lib/api/mock.ts`. Góc trên hiện nhãn "API giả lập".
- Có backend: chép `.env.example` thành `.env.local`, điền `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` rồi chạy lại `npm run dev`.

Định dạng request và response: [`../docs/api-contract.md`](../docs/api-contract.md).

Ở chế độ giả lập, màn chụp có hàng "Giả lập" để chọn kết quả trả về (Ảnh thật / Thiếu căn cứ / Ảnh AI) và nút "Ảnh demo" để thêm ảnh vẽ sẵn khi máy không có camera.

## Camera

- Trình duyệt chỉ cho mở camera trên `localhost` hoặc HTTPS.
- Thử trên điện thoại cùng mạng Wi-Fi: chạy `npx next dev --experimental-https`, mở `https://<IP máy>:3000` trên điện thoại và chấp nhận chứng chỉ tự ký.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `src/app/page.tsx` | Trang chủ |
| `src/app/khieu-nai/` | Tạo khiếu nại → `chup/` (chụp xác thực) → `ket-qua/` (kết quả) |
| `src/components/capture/` | Camera, đồng hồ đếm ngược, ảnh demo |
| `src/components/result/` | Kết luận, ảnh có khoanh vùng, danh sách tín hiệu |
| `src/lib/api/` | Kiểu dữ liệu, gọi API, API giả lập |
| `src/lib/claim-store.tsx` | Trạng thái khiếu nại dùng chung giữa các màn |
| `src/lib/orders.ts` | Đơn hàng mẫu (hư cấu) |

## Kiểm tra trước khi đẩy code

```powershell
npm run lint
npm run build
```
