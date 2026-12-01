-- Migration 003: đổi tên hiển thị sản phẩm thành "Really" (shop của đơn "Đồ vật bất kỳ").
-- Chạy trong Supabase → SQL Editor sau 002. Chạy lại an toàn.

update public.orders
set shop = 'Really Demo'
where id = 'DH-FREE';
