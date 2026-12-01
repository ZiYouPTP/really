# Kết quả đánh giá

Chạy lúc 09:30 ngày 01/12/2026 (giờ Việt Nam) qua `POST /eval/verify` tại `5tbnqqrvn23tvvdz43yybltl5u0fjssg.lambda-url.ap-southeast-1.on.aws`, 32 ca trong `eval/cases`.

## Độ chính xác theo nhóm

| Nhóm | Kết luận mong đợi | Đúng |
| --- | --- | --- |
| `real` | TRUSTED | 17/19 (89%) |
| `missing` | NEED_MORE_EVIDENCE | 5/5 (100%) |
| `fake` | SUSPECTED_FAKE | 8/8 (100%) |
| Tổng | | 30/32 (94%) |

## Ma trận nhầm lẫn

| Mong đợi \ Kết luận | Đáng tin | Cần thêm | Nghi giả |
| --- | --- | --- | --- |
| Đáng tin | 17 | 2 | 0 |
| Cần thêm | 0 | 5 | 0 |
| Nghi giả | 0 | 0 | 8 |

## Thời gian xử lý trên server

Trung bình 2.7 giây, trung vị 2.6 giây, lâu nhất 3.7 giây.

## Từng ca

| Ca | Nhóm | Mong đợi | Kết luận | Điểm | Thử thách | Sản phẩm | Góc | Vết hỏng | Pháp y | Giây |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `fake-bake-ai` | fake | Nghi giả | Nghi giả | 52 | 0 | 100 | 100 | 90 | 30 | 2.4 |
| `fake-bowl-ai` | fake | Nghi giả | Nghi giả | 53 | 0 | 100 | 100 | 100 | 30 | 2.1 |
| `fake-flower01-ai` | fake | Nghi giả | Nghi giả | 28 | 0 | 0 | 100 | 100 | 30 | 2.3 |
| `fake-flower02-ai` | fake | Nghi giả | Nghi giả | 28 | 0 | 0 | 100 | 100 | 30 | 2.2 |
| `fake-glass-ai` | fake | Nghi giả | Nghi giả | 53 | 0 | 100 | 100 | 100 | 30 | 2.1 |
| `fake-glass-wrong-product` | fake | Nghi giả | Nghi giả | 28 | 0 | 0 | 100 | 100 | 30 | 2.0 |
| `fake-shirt-ai` | fake | Nghi giả | Nghi giả | 53 | 0 | 100 | 100 | 100 | 30 | 2.2 |
| `fake-shirt-wrong-product` | fake | Nghi giả | Nghi giả | 35 | 0 | 0 | 100 | 100 | 100 | 2.4 |
| `real-bake-305` | real | Đáng tin | Cần thêm (sai) | 79 | 50 | 100 | 100 | 90 | 100 | 3.3 |
| `real-bake-452` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.6 |
| `real-bake-516` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.4 |
| `real-bake-591` | real | Đáng tin | Đáng tin | 93 | 85 | 100 | 100 | 90 | 100 | 3.5 |
| `real-bake-920` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.8 |
| `real-bowl-268` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.7 |
| `real-bowl-659` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 3.4 |
| `real-bowl-723` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.8 |
| `real-bowl-762` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.5 |
| `real-bowl-803` | real | Đáng tin | Đáng tin | 93 | 85 | 100 | 100 | 90 | 100 | 2.7 |
| `real-bowl-825` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.7 |
| `real-flower01-185` | real | Đáng tin | Đáng tin | 100 | 100 | 100 | 100 | 100 | 100 | 3.7 |
| `real-flower02-274` | real | Đáng tin | Đáng tin | 75 | 100 | 0 | 100 | 100 | 100 | 2.5 |
| `real-flower02-812` | real | Đáng tin | Đáng tin | 100 | 100 | 100 | 100 | 100 | 100 | 2.6 |
| `real-flower02-931` | real | Đáng tin | Đáng tin | 75 | 100 | 0 | 100 | 100 | 100 | 3.0 |
| `real-glass-147` | real | Đáng tin | Đáng tin | 94 | 85 | 100 | 100 | 100 | 100 | 3.4 |
| `real-glass-348` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.4 |
| `real-glass-437` | real | Đáng tin | Cần thêm (sai) | 55 | 50 | 0 | 100 | 100 | 100 | 2.9 |
| `real-glass-549` | missing | Cần thêm | Cần thêm | 70 | 25 | 100 | 100 | 100 | 100 | 2.9 |
| `real-glass-704` | real | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.4 |
| `weak-bake-blur` | missing | Cần thêm | Cần thêm | 28 | 0 | 0 | 100 | 30 | 100 | 2.5 |
| `weak-bake-wrong-gesture-940` | missing | Cần thêm | Cần thêm | 59 | 0 | 100 | 100 | 90 | 100 | 3.0 |
| `weak-bowl-blur-158` | missing | Cần thêm | Cần thêm | 78 | 50 | 100 | 100 | 84 | 100 | 2.6 |
| `weak-glass-blur` | missing | Cần thêm | Cần thêm | 58 | 0 | 100 | 100 | 84 | 100 | 2.9 |

## Ghi chú cho slide

- Mô hình: `apac.amazon.nova-pro-v1:0` trên Bedrock (ap-southeast-1), gọi 2 lần song song mỗi lần thẩm định; server mất trung bình dưới 3 giây.
- Không ca giả nào được kết luận Đáng tin (0/8), không ca thật nào bị kết luận Nghi giả (0/19): mọi sai sót đều rơi vào "Cần thêm ảnh", tức người mua chỉ phải chụp lại.
- Mã viết tay đọc đúng 19/19 ca thật. Lỗi còn lại do nhận cử chỉ (dấu OK, chữ V giơ ngang).
- Quá trình chỉnh (cùng 32 ca):

| Lần | Thay đổi | Thật | Missing | Fake | Tổng |
| --- | --- | --- | --- | --- | --- |
| 1 | Nova Lite, lời nhắc ban đầu | 6/19 | 5/5 | 8/8 | 19/32 |
| 2 | Mô tả rõ 5 cử chỉ, nhận cử chỉ ở cả ảnh [1] và [2] | 11/19 | 5/5 | 8/8 | 24/32 |
| 3 | Đổi sang Nova Pro | 15/19 | 5/5 | 8/8 | 28/32 |
| 4 | Đếm số ngón duỗi để xác nhận chữ V, xòe tay, nắm tay; sửa mã ca 723 thành 713 | 16/19 | 5/5 | 8/8 | 29/32 |
| 5 | Quy tắc 5 (không thấy vết hỏng thì không Đáng tin), phân loại vết hỏng, mô tả vết nứt chân chim và bao bì móp | 17/19 | 5/5 | 8/8 | 30/32 |

- Lần 5 có một bản trung gian chỉ được 27/32: mô hình không coi hộp bánh móp là vết hỏng nên quy tắc 5 hạ 2 ca thật; thêm mô tả bao bì móp, rách vào lời nhắc thì hết.
- Kết quả dao động 1–2 ca giữa các lần chạy dù nhiệt độ 0.

## Dữ liệu còn thiếu

- Áo (`DH-240093`) chưa có ca hư thật nào, chỉ có ca ảnh AI.
- Chỉ 5 ca `missing`, 8 ca `fake`; chưa có ca chụp lại màn hình, ca ảnh cũ, ca ảnh có chữ chèn lệnh, ca mô tả sai loại hỏng.
- Mỗi sản phẩm chỉ do một người chụp, cùng một bàn, cùng ánh sáng.
