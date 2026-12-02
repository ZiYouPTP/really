-- Migration 004: thêm 7 đơn cho sản phẩm mới trong DATA-01 (ảnh ở eval/products/<mã đơn>/).
-- Chạy trong Supabase → SQL Editor sau 003. Chạy lại an toàn (ON CONFLICT DO NOTHING).
-- image_urls do scripts/upload_product_images.py điền sau khi chạy migration này.
-- Váy dùng loại `shirt`, quần short dùng `pants` (hợp đồng API chỉ có 6 loại).
--
-- DH-240094 (áo ba lỗ đen, migration 003) không thêm ở đây: ảnh shop của nó là DATA-01/shirt_02.

insert into public.orders
    (id, product, variant, price, shipping_fee, shop, shop_badge, seller_id, buyer_id, buyer_name,
     status, category, ordered_at, delivered_at, return_deadline, return_issues)
values
    ('DH-240121', 'Cốc thủy tinh có quai 350 ml', 'Trong suốt, 1 cái', 39000, 15000,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'cup',
     '2026-11-22T02:15:00Z', '2026-11-24T08:40:00Z', '2026-12-31T16:59:59Z',
     array['Vỡ, mẻ', 'Nứt', 'Sai mẫu', 'Khác']),
    ('DH-240122', 'Áo polo thể thao phối sọc', 'Đen phối xám, Size L', 185000, 15000,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     '2026-11-25T03:05:00Z', '2026-11-27T09:20:00Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Bẩn, ố vải', 'Sai màu', 'Khác']),
    ('DH-240123', 'Áo polo cổ bẻ thêu chữ', 'Trắng cổ nâu, Size L', 165000, 15000,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     '2026-11-25T07:45:00Z', '2026-11-27T10:05:00Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Bẩn, ố vải', 'Sai kích thước', 'Khác']),
    ('DH-240124', 'Quần short thể thao lưng thun', 'Nâu, Size L', 115000, 15000,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'pants',
     '2026-11-26T04:30:00Z', '2026-11-28T08:15:00Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Bẩn, ố vải', 'Sai kích thước', 'Khác']),
    ('DH-240125', 'Váy dạ hội xếp nếp đính cài', 'Nâu, Size M', 450000, 0,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     '2026-11-28T02:00:00Z', '2026-11-30T07:30:00Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Sai màu', 'Sai mẫu', 'Khác']),
    ('DH-240126', 'Váy dạ hội cổ đổ', 'Đỏ rượu vang, Size M', 490000, 0,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     '2026-11-29T02:00:00Z', '2026-12-01T07:30:00Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Sai màu', 'Sai mẫu', 'Khác']),
    ('DH-240127', 'Váy dạ hội cổ yếm', 'Đỏ rượu vang, Size M', 470000, 0,
     'NVDIA SHOP', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     '2026-11-30T02:00:00Z', '2026-12-02T07:30:00Z', '2026-12-31T16:59:59Z',
     array['Rách, lỗi may', 'Sai màu', 'Sai mẫu', 'Khác'])
on conflict (id) do nothing;
