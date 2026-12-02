-- Migration 003: ghi lại dữ liệu mẫu đã chỉnh trực tiếp trên Supabase (02/12). Chạy lại an toàn.
-- Không đổi status, image_urls của đơn (ảnh do scripts/upload_product_images.py điền).

-- Áo ba lỗ: tên, giá mới, thêm lỗi "Sai màu" (dùng cho khiếu nại giao sai màu)
update public.orders
set product = 'Áo Ba Lỗ Vải Dry Gân Nhiều Màu',
    price = 126000,
    shipping_fee = 0,
    return_issues = array['Rách, lỗi may', 'Bẩn, ố vải', 'Sai kích thước', 'Sai màu', 'Khác']
where id = 'DH-240093';

-- Áo cùng mẫu, màu đen: người mua đặt áo đen, nhận áo trắng (ca demo "Áo sai màu")
insert into public.orders
    (id, product, variant, price, shipping_fee, shop, shop_badge, seller_id, buyer_id, buyer_name,
     status, category, ordered_at, delivered_at, return_deadline, return_issues)
values
    ('DH-240094', 'Áo Ba Lỗ Vải Dry Gân Nhiều Màu', 'Đen, Size L', 126000, 0, 'NVDIA SHOP', 'Star Shop',
     'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     '2026-10-26T13:25:24Z', '2026-10-26T13:39:13Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Bẩn, ố vải', 'Sai kích thước', 'Sai màu', 'Khác'])
on conflict (id) do nothing;

-- Đồ vật bất kỳ
-- status về delivered: trước đây một khiếu nại thử làm đơn kẹt ở return_review (code nay giữ DH-FREE luôn mở)
update public.orders set shop = 'NVDIA SHOP', variant = 'Sản phẩm thử', status = 'delivered' where id = 'DH-FREE';

-- Ca demo (ảnh ở product-images/demo/<thư mục trong image_paths>)
update public.demo_cases
set title = 'Áo sai màu', order_id = 'DH-240094', code = '268', gesture = 'Làm dấu OK', angle = 'Chụp từ trên xuống',
    image_paths = array['demo/demo-ao-sai-mau/0.jpg', 'demo/demo-ao-sai-mau/1.jpg', 'demo/demo-ao-sai-mau/2.jpg'],
    expected_verdict = 'TRUSTED'
where case_id = 'demo-bat-that';

update public.demo_cases
set title = 'Gửi ảnh hoa khác', order_id = 'DH-240064', code = '615', gesture = 'Giơ ngón cái',
    angle = 'Chụp nghiêng',
    image_paths = array['demo/demo-sai-hoa/0.jpg', 'demo/demo-sai-hoa/1.jpg', 'demo/demo-sai-hoa/2.jpg'],
    expected_verdict = 'SUSPECTED_FAKE'
where case_id = 'demo-coc-khac';
