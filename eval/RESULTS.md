# Kết quả đánh giá

Chạy lúc 10:47 ngày 01/12/2026 (giờ Việt Nam) qua `POST /eval/verify` tại `5tbnqqrvn23tvvdz43yybltl5u0fjssg.lambda-url.ap-southeast-1.on.aws`, 42 ca trong `eval/cases`.

## Độ chính xác theo nhóm

| Nhóm | Kết luận mong đợi | Đúng |
| --- | --- | --- |
| `real` | TRUSTED | 15/19 (79%) |
| `missing` | NEED_MORE_EVIDENCE | 5/5 (100%) |
| `fake` | SUSPECTED_FAKE | 18/18 (100%) |
| Tổng | | 38/42 (90%) |

## Theo nhóm và độ khó

| Nhóm | easy | medium | hard |
| --- | --- | --- | --- |
| `real` | 10/10 (100%) | 5/8 (62%) | 0/1 (0%) |
| `missing` | 3/3 (100%) | 0/0 | 2/2 (100%) |
| `fake` | 1/1 (100%) | 7/7 (100%) | 10/10 (100%) |

## Ma trận nhầm lẫn

| Mong đợi \ Kết luận | Đáng tin | Cần thêm | Nghi giả |
| --- | --- | --- | --- |
| Đáng tin | 15 | 4 | 0 |
| Cần thêm | 0 | 5 | 0 |
| Nghi giả | 0 | 0 | 18 |

## Thời gian xử lý trên server

Trung bình 2.8 giây, trung vị 2.8 giây, lâu nhất 4.7 giây.

## Từng ca

| Ca | Nhóm | Độ khó | Mong đợi | Kết luận | Điểm | Thử thách | Sản phẩm | Góc | Vết hỏng | Pháp y | Giây |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `real-bake-305` | real | medium | Đáng tin | Cần thêm (sai) | 79 | 50 | 100 | 100 | 90 | 100 | 4.7 |
| `real-bake-452` | real | easy | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.6 |
| `real-bake-516` | real | easy | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 3.0 |
| `real-bake-591` | real | medium | Đáng tin | Đáng tin | 94 | 85 | 100 | 100 | 100 | 100 | 3.1 |
| `real-bake-920` | real | easy | Đáng tin | Đáng tin | 94 | 85 | 100 | 100 | 100 | 100 | 2.8 |
| `real-bowl-268` | real | easy | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 3.5 |
| `real-bowl-659` | real | easy | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 2.8 |
| `real-bowl-723` | real | hard | Đáng tin | Cần thêm (sai) | 79 | 50 | 100 | 100 | 90 | 100 | 2.6 |
| `real-bowl-762` | real | easy | Đáng tin | Đáng tin | 99 | 100 | 100 | 100 | 90 | 100 | 3.0 |
| `real-bowl-803` | real | medium | Đáng tin | Đáng tin | 93 | 85 | 100 | 100 | 90 | 100 | 2.6 |
| `real-bowl-825` | real | medium | Đáng tin | Đáng tin | 100 | 100 | 100 | 100 | 100 | 100 | 2.6 |
| `real-flower01-185` | real | medium | Đáng tin | Đáng tin | 100 | 100 | 100 | 100 | 100 | 100 | 3.6 |
| `real-flower02-274` | real | easy | Đáng tin | Đáng tin | 75 | 100 | 0 | 100 | 100 | 100 | 3.0 |
| `real-flower02-812` | real | easy | Đáng tin | Đáng tin | 100 | 100 | 100 | 100 | 100 | 100 | 2.7 |
| `real-flower02-931` | real | medium | Đáng tin | Đáng tin | 75 | 100 | 0 | 100 | 100 | 100 | 2.9 |
| `real-glass-147` | real | easy | Đáng tin | Đáng tin | 93 | 85 | 100 | 100 | 90 | 100 | 3.0 |
| `real-glass-348` | real | easy | Đáng tin | Đáng tin | 100 | 100 | 100 | 100 | 100 | 100 | 2.9 |
| `real-glass-437` | real | medium | Đáng tin | Cần thêm (sai) | 55 | 50 | 0 | 100 | 100 | 100 | 3.0 |
| `real-glass-704` | real | medium | Đáng tin | Cần thêm (sai) | 79 | 50 | 100 | 100 | 90 | 100 | 2.9 |
| `real-glass-549` | missing | hard | Cần thêm | Cần thêm | 70 | 25 | 100 | 100 | 100 | 100 | 2.8 |
| `weak-bake-blur` | missing | easy | Cần thêm | Cần thêm | 28 | 0 | 0 | 100 | 30 | 100 | 2.3 |
| `weak-bake-wrong-gesture-940` | missing | hard | Cần thêm | Cần thêm | 60 | 0 | 100 | 100 | 100 | 100 | 3.1 |
| `weak-bowl-blur-158` | missing | easy | Cần thêm | Cần thêm | 78 | 50 | 100 | 100 | 84 | 100 | 2.8 |
| `weak-glass-blur` | missing | easy | Cần thêm | Cần thêm | 33 | 0 | 0 | 100 | 80 | 100 | 2.6 |
| `fake-bake-ai` | fake | medium | Nghi giả | Nghi giả | 52 | 0 | 100 | 100 | 90 | 30 | 2.6 |
| `fake-bowl-ai` | fake | medium | Nghi giả | Nghi giả | 53 | 0 | 100 | 100 | 100 | 30 | 2.4 |
| `fake-code-edit-bake-917` | fake | hard | Nghi giả | Nghi giả | 86 | 85 | 100 | 100 | 90 | 30 | 2.6 |
| `fake-code-edit-bowl-149` | fake | hard | Nghi giả | Nghi giả | 72 | 50 | 100 | 100 | 90 | 30 | 3.1 |
| `fake-code-edit-bowl-531` | fake | hard | Nghi giả | Nghi giả | 92 | 100 | 100 | 100 | 90 | 30 | 2.6 |
| `fake-code-edit-flower02-605` | fake | hard | Nghi giả | Nghi giả | 68 | 100 | 0 | 100 | 100 | 30 | 3.1 |
| `fake-code-edit-glass-386` | fake | hard | Nghi giả | Nghi giả | 73 | 50 | 100 | 100 | 100 | 30 | 2.6 |
| `fake-damage-edit-bake-591` | fake | hard | Nghi giả | Nghi giả | 87 | 85 | 100 | 100 | 100 | 30 | 2.8 |
| `fake-damage-edit-bowl-659` | fake | hard | Nghi giả | Nghi giả | 93 | 100 | 100 | 100 | 100 | 30 | 2.8 |
| `fake-damage-edit-glass-437` | fake | hard | Nghi giả | Nghi giả | 93 | 100 | 100 | 100 | 100 | 30 | 2.5 |
| `fake-flower01-ai` | fake | medium | Nghi giả | Nghi giả | 28 | 0 | 0 | 100 | 100 | 30 | 2.3 |
| `fake-flower02-ai` | fake | medium | Nghi giả | Nghi giả | 28 | 0 | 0 | 100 | 100 | 30 | 2.5 |
| `fake-glass-ai` | fake | medium | Nghi giả | Nghi giả | 53 | 0 | 100 | 100 | 100 | 30 | 2.3 |
| `fake-glass-wrong-product` | fake | easy | Nghi giả | Nghi giả | 28 | 0 | 0 | 100 | 100 | 30 | 2.2 |
| `fake-screen-bowl-762` | fake | hard | Nghi giả | Nghi giả | 93 | 85 | 100 | 100 | 90 | 100 | 2.5 |
| `fake-screen-glass-348` | fake | hard | Nghi giả | Nghi giả | 94 | 85 | 100 | 100 | 100 | 100 | 2.8 |
| `fake-shirt-ai` | fake | medium | Nghi giả | Nghi giả | 53 | 0 | 100 | 100 | 100 | 30 | 2.4 |
| `fake-shirt-wrong-product` | fake | medium | Nghi giả | Nghi giả | 35 | 0 | 0 | 100 | 100 | 100 | 2.3 |

## Ghi chú cho slide

- Mô hình: `apac.amazon.nova-pro-v1:0` trên Bedrock (ap-southeast-1), gọi 2 lần song song mỗi lần thẩm định; server mất trung bình dưới 3 giây.
- Không ca giả nào được kết luận Đáng tin (0/18, gồm 10 ca ảnh sửa khó: sửa số trên giấy, phóng đại vết hỏng, chụp lại màn hình), không ca thật nào bị kết luận Nghi giả (0/19): mọi sai sót đều rơi vào "Cần thêm ảnh", tức người mua chỉ phải chụp lại.
- Mã viết tay đọc đúng 19/19 ca thật. Lỗi còn lại do nhận cử chỉ (dấu OK, chữ V giơ ngang).
- Quá trình chỉnh (lần 1–5 trên 32 ca, lần 7 trên 42 ca):

| Lần | Thay đổi | Thật | Missing | Fake | Tổng |
| --- | --- | --- | --- | --- | --- |
| 1 | Nova Lite, lời nhắc ban đầu | 6/19 | 5/5 | 8/8 | 19/32 |
| 2 | Mô tả rõ 5 cử chỉ, nhận cử chỉ ở cả ảnh [1] và [2] | 11/19 | 5/5 | 8/8 | 24/32 |
| 3 | Đổi sang Nova Pro | 15/19 | 5/5 | 8/8 | 28/32 |
| 4 | Đếm số ngón duỗi để xác nhận chữ V, xòe tay, nắm tay; sửa mã ca 723 thành 713 | 16/19 | 5/5 | 8/8 | 29/32 |
| 5 | Quy tắc 5 (không thấy vết hỏng thì không Đáng tin), phân loại vết hỏng, mô tả vết nứt chân chim và bao bì móp | 17/19 | 5/5 | 8/8 | 30/32 |
| 6 | Thêm 10 ca ảnh sửa khó (DATA-04): trước khi sửa hệ thống bị lừa 7/10, bắt 0/10 | | | | |
| 7 | Pháp y bắt ảnh cũ bị sửa (gần trùng ảnh khiếu nại trước), quy tắc 6 ảnh chụp màn hình | 15/19 | 5/5 | 18/18 | 38/42 |

- Lần 5 có một bản trung gian chỉ được 27/32: mô hình không coi hộp bánh móp là vết hỏng nên quy tắc 5 hạ 2 ca thật; thêm mô tả bao bì móp, rách vào lời nhắc thì hết.
- Kết quả dao động 1–2 ca giữa các lần chạy dù nhiệt độ 0.

## Dữ liệu còn thiếu

- Áo (`DH-240093`) chưa có ca hư thật nào, chỉ có ca ảnh AI.
- Chỉ 5 ca `missing`, 8 ca `fake`; chưa có ca chụp lại màn hình, ca ảnh cũ, ca ảnh có chữ chèn lệnh, ca mô tả sai loại hỏng.
- Mỗi sản phẩm chỉ do một người chụp, cùng một bàn, cùng ánh sáng.
