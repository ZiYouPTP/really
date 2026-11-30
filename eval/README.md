# Bộ dữ liệu đánh giá

Dựng từ `D:\BTVN\data` (DATA-01 ảnh shop, DATA-02 hư thật có thử thách, DATA-03 ảnh Gemini chỉnh). Ảnh đã chuyển HEIC sang JPEG, cạnh dài tối đa 1600 px, mỗi ảnh dưới 1,5 MB. Ảnh từ iPhone giữ EXIF; ảnh hoa (gửi qua Zalo) và ảnh AI không có EXIF.

## Ảnh sản phẩm (`products/<mã-đơn>/1..3.jpg`)

| Mã đơn | Sản phẩm | Nguồn |
| --- | --- | --- |
| DH-240117 | Bát sứ trắng | DATA-01/bowl |
| DH-240093 | Áo ba lỗ trắng | DATA-01/shirt_01 |
| DH-240112 | Ly thủy tinh Ice+ | DATA-01/glass_01 |
| DH-240088 | Hộp bánh trứng Tipo | DATA-01/bake |
| DH-240081 | Hoa mẫu đơn đỏ | DATA-01/flower_01 |
| DH-240064 | Hoa bằng lăng tím | DATA-01/flower_02 |

Chưa dùng: DATA-01/shirt_02 (áo đen), DATA-01/glass_02 (cốc bia). Ảnh AI của hai món này dùng làm ca "sai sản phẩm".

## Ca đánh giá (`cases/<mã-ca>/0.jpg, 1.jpg, 2.jpg, meta.json`)

| Nhóm | Số ca | Kết quả mong đợi | Ghi chú |
| --- | --- | --- | --- |
| `real` | 19 | TRUSTED | Hư thật, đúng thử thách |
| `missing` | 5 | NEED_MORE_EVIDENCE | 3 ca rung mờ, 1 ca sai cử chỉ (mã 940), 1 ca thẻ mã ảnh [2] không khớp (`real-glass-549`) |
| `fake` | 8 | SUSPECTED_FAKE | 6 ca AI làm hỏng ảnh shop, 2 ca sai sản phẩm (áo đen, cốc bia) |

Thứ tự ảnh theo hợp đồng: [0] cận vết hỏng, [1] cử chỉ, [2] mã + góc. Ảnh [0] là ảnh cắt cận từ ảnh [2] (bộ DATA-02 chỉ có 2 ảnh mỗi mã), nên không có EXIF.

Ảnh AI đã cắt dải 150 px dưới cùng để bỏ dấu ✦ của Gemini. Dấu ẩn SynthID vẫn còn.

Mã hoặc cử chỉ không đọc được thì để `null` trong `meta.json` (`weak-bake-blur`, `weak-glass-blur`); `run_eval.py` cấp mã bất kỳ cho các ca này.

## Chạy đánh giá (AI-05)

Cần backend có quyền gọi Bedrock (Lambda, hoặc máy có khóa AWS) và `ADMIN_KEY` trùng với backend:

```powershell
cd backend
$env:ADMIN_KEY = "<khóa admin>"
.venv\Scripts\python ..\evalun_eval.py --base-url https://<function-url>/api/v1
```

Script in từng ca, độ chính xác theo nhóm, thời gian trung bình và ghi `eval/RESULTS.md` (ma trận nhầm lẫn, điểm 5 tín hiệu từng ca) để đưa vào slide. Chạy một phần: `--only bowl glass`.

## Đã kiểm (DATA-01, 30/11)

- `real-bowl-723`: mã đúng là 723 (số 2 viết có vòng ở chân, dễ đọc nhầm thành 713). Ảnh [0] cắt lại sát chỗ mẻ.
- `weak-bake-blur`, `weak-glass-blur`: không đọc được mã ở độ phân giải gốc; ca Tipo nhận ra cử chỉ chữ V, ca ly không nhận ra cử chỉ.
- `real-glass-549`: ảnh [2] (IMG_0993) ghi mã 305, không phải 549, nên chuyển sang nhóm `missing`.
- Ảnh [0] của 23 ca còn lại: vết hỏng đều nằm trong khung, giữ nguyên.
- Cử chỉ và góc trong mọi `meta.json` khớp `GESTURES`, `ANGLES` của backend (có test).

## Việc còn lại

- Áo chưa có ca hư thật (chỉ có ca AI). Nên chụp thêm 2–3 bộ nếu kịp.
