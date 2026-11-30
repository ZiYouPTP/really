-- Thật Không? · Migration 002 (DATA-01): thay 6 đơn mẫu bằng sản phẩm thật có ảnh trong eval/products.
-- Chạy trong Supabase → SQL Editor sau 001_init.sql. Chạy lại an toàn (chỉ UPDATE theo mã đơn).
--
-- Không đổi ordered_at, delivered_at, return_deadline, status, buyer_id, seller_id: giữ nguyên
-- thứ tự hiển thị và hạn đổi trả đã gia hạn. image_urls do scripts/upload_product_images.py điền.
-- Bát, ly, hộp Tipo dùng loại `cup` để không phải đổi hợp đồng API.

update public.orders as o
set product       = v.product,
    variant       = v.variant,
    price         = v.price,
    shipping_fee  = v.shipping_fee,
    shop          = 'NVDIA SHOP',
    shop_badge    = 'Star Shop',
    category      = v.category,
    return_issues = v.return_issues
from (values
    ('DH-240117', 'Bát sứ trắng trơn 11,5 cm', 'Trắng, 1 cái', 35000, 15000, 'cup',
     array['Vỡ, mẻ', 'Nứt', 'Trầy men', 'Khác']),
    ('DH-240093', 'Áo ba lỗ nam cotton gân', 'Trắng, Size L', 59000, 15000, 'shirt',
     array['Rách, lỗi may', 'Bẩn, ố vải', 'Sai kích thước', 'Khác']),
    ('DH-240112', 'Ly thủy tinh Ice+ 250 ml', 'Trong suốt, in chữ', 25000, 15000, 'cup',
     array['Vỡ, mẻ', 'Nứt', 'Bong chữ in', 'Khác']),
    ('DH-240088', 'Hộp bánh trứng Tipo 39 g', 'Hộp 39 g', 12000, 15000, 'cup',
     array['Móp, rách hộp', 'Bánh vỡ vụn', 'Hết hạn sử dụng', 'Khác']),
    ('DH-240081', 'Bó hoa mẫu đơn đỏ', 'Đỏ, 1 bó', 45000, 0, 'flower',
     array['Héo, úa', 'Dập cánh', 'Gãy cành', 'Khác']),
    ('DH-240064', 'Cành hoa bằng lăng tím', 'Tím, 1 cành', 30000, 0, 'flower',
     array['Héo, úa', 'Rụng hoa', 'Gãy cành', 'Khác'])
) as v (id, product, variant, price, shipping_fee, category, return_issues)
where o.id = v.id;

-- "Đồ vật bất kỳ" giữ nguyên, chỉ để lỗi chung chung.
update public.orders
set return_issues = array['Hỏng, vỡ', 'Trầy xước', 'Khác']
where id = 'DH-FREE';
