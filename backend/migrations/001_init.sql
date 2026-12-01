-- Thật Không? · Migration 001: bảng và dữ liệu mẫu theo docs/api-contract.md (v1.2), mục 4.
-- Chạy một lần trong Supabase → SQL Editor. Chạy lại an toàn: bảng dùng IF NOT EXISTS,
-- dữ liệu mẫu dùng ON CONFLICT DO NOTHING.
--
-- Bảo mật: bật Row Level Security và KHÔNG tạo policy nào. Khóa anon (công khai) không đọc
-- hay ghi được gì; chỉ backend dùng khóa service_role (bỏ qua RLS) mới truy cập được.

-- ---------------------------------------------------------------------------
-- Đơn hàng
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
    id               text primary key,
    product          text not null,
    description      text,
    variant          text,
    quantity         integer not null default 1 check (quantity > 0),
    price            integer not null check (price >= 0),
    shipping_fee     integer not null default 0 check (shipping_fee >= 0),
    total_price      integer generated always as (price * quantity + shipping_fee) stored,
    shop             text not null,
    shop_badge       text check (shop_badge in ('Mall', 'Star Shop')),
    seller_id        text not null,
    buyer_id         text not null,
    buyer_name       text,
    status           text not null default 'delivered'
                     check (status in ('pending', 'shipping', 'delivered', 'return_review', 'refunded', 'cancelled')),
    category         text not null
                     check (category in ('cup', 'pants', 'shirt', 'powerbank', 'flower', 'headphones')),
    image_urls       text[] not null default '{}',
    ordered_at       timestamptz,
    delivered_at     timestamptz,
    return_deadline  timestamptz,
    return_issues    text[] not null default '{}',
    created_at       timestamptz not null default now()
);

create index if not exists orders_buyer_idx on public.orders (buyer_id);
create index if not exists orders_seller_idx on public.orders (seller_id);

-- ---------------------------------------------------------------------------
-- Thử thách: hạn 120 giây, dùng một lần (used_at chỉ được đặt khi đang null)
-- ---------------------------------------------------------------------------
create table if not exists public.challenges (
    challenge_id  text primary key,
    order_id      text not null references public.orders (id) on delete cascade,
    user_id       text,  -- điền khi có đăng nhập
    code          text not null check (code ~ '^[0-9]{3}$'),
    gesture       text not null,
    angle         text not null,
    issued_at     timestamptz not null default now(),
    expires_at    timestamptz not null,
    used_at       timestamptz
);

create index if not exists challenges_unused_by_order_idx
    on public.challenges (order_id) where used_at is null;

-- ---------------------------------------------------------------------------
-- Khiếu nại và 5 tín hiệu
-- ---------------------------------------------------------------------------
create table if not exists public.claims (
    claim_id            text primary key,
    order_id            text not null references public.orders (id) on delete cascade,
    challenge_id        text references public.challenges (challenge_id) on delete set null,
    buyer_id            text not null,
    buyer_name          text,
    description         text not null default '',
    status              text not null default 'pending_review'
                        check (status in ('pending_review', 'approved', 'rejected', 'retake_requested', 'failed')),
    source              text not null default 'live' check (source in ('live', 'demo', 'eval')),
    submitted_at        timestamptz not null default now(),
    verdict             text check (verdict in ('TRUSTED', 'NEED_MORE_EVIDENCE', 'SUSPECTED_FAKE')),
    score               integer check (score between 0 and 100),
    summary             text,
    explanation         text,
    recommended_action  text check (recommended_action in ('REFUND', 'REQUEST_MORE_PHOTOS', 'HUMAN_REVIEW')),
    suggested_reply     text,
    -- [{"image_index": 0, "path": "claim-images/<claim_id>/1.jpg", "captured_at": "..."}]
    -- Lưu đường dẫn trong kho ảnh; URL ký hạn 10 phút được tạo khi trả về.
    evidence            jsonb not null default '[]',
    seller_decision     text not null default 'pending'
                        check (seller_decision in ('pending', 'approved', 'rejected', 'retake_requested')),
    seller_note         text,
    decided_by          text,
    decided_at          timestamptz,
    latency_ms          integer,
    model_id            text,
    input_tokens        integer,
    output_tokens       integer
);

create index if not exists claims_order_idx on public.claims (order_id);
create index if not exists claims_review_idx on public.claims (status, score);

create table if not exists public.claim_signals (
    claim_id   text not null references public.claims (claim_id) on delete cascade,
    signal_id  text not null
               check (signal_id in ('challenge', 'product_match', 'angle_consistency', 'damage_plausibility', 'forensics')),
    label      text not null,
    weight     numeric(5, 1) not null,
    score      integer not null check (score between 0 and 100),
    status     text not null check (status in ('pass', 'warn', 'fail', 'not_applicable')),
    detail     text not null,
    regions    jsonb not null default '[]',
    primary key (claim_id, signal_id)
);

-- ---------------------------------------------------------------------------
-- Ca demo cho trang /thu-ngay (nạp bằng scripts/seed_demo_cases.py)
-- ---------------------------------------------------------------------------
create table if not exists public.demo_cases (
    case_id           text primary key,
    title             text not null,
    description       text not null,
    order_id          text not null references public.orders (id) on delete cascade,
    code              text not null check (code ~ '^[0-9]{3}$'),
    gesture           text not null,
    angle             text not null,
    -- 3 đường dẫn trong kho ảnh, theo thứ tự: chỗ hỏng, cử chỉ, mã theo góc
    image_paths       text[] not null check (array_length(image_paths, 1) = 3),
    thumbnail_path    text,
    expected_verdict  text check (expected_verdict in ('TRUSTED', 'NEED_MORE_EVIDENCE', 'SUSPECTED_FAKE')),
    sort_order        integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Row Level Security: không policy nào = chỉ khóa service_role truy cập được
-- ---------------------------------------------------------------------------
alter table public.orders        enable row level security;
alter table public.challenges    enable row level security;
alter table public.claims        enable row level security;
alter table public.claim_signals enable row level security;
alter table public.demo_cases    enable row level security;

-- ---------------------------------------------------------------------------
-- Kho ảnh: ảnh gốc của shop đọc công khai, ảnh khiếu nại riêng tư (chỉ URL ký)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true),
       ('claim-images', 'claim-images', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Dữ liệu mẫu: 7 đơn, trùng mã với backend/app/orders.py và dữ liệu mẫu của frontend.
-- Người mua usr_buyer_1, người bán usr_seller_1, đã giao, hạn đổi trả sau 14 ngày.
-- ---------------------------------------------------------------------------
insert into public.orders
    (id, product, variant, price, shipping_fee, shop, shop_badge, seller_id, buyer_id, buyer_name,
     status, category, ordered_at, delivered_at, return_deadline, return_issues)
values
    ('DH-240093', 'Áo sơ mi linen tay dài cổ đứng', 'Trắng ngà, Size M', 289000, 15000,
     'Gốm Lam Thủy', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'shirt',
     now() - interval '9 days', now() - interval '5 days', now() + interval '14 days',
     array['Rách, lỗi may', 'Sai kích thước / mẫu', 'Sai màu', 'Bẩn, ố vải']),
    ('DH-240112', 'Quần Jean Ống Suông Xám Bạc Form Rộng', 'Xám Bạc - Premium, Size 30', 205000, 0,
     'Gốm Lam Thủy', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'pants',
     now() - interval '8 days', now() - interval '5 days', now() + interval '14 days',
     array['Rách, lỗi may', 'Sai kích thước / mẫu', 'Sai màu', 'Bẩn, ố vải']),
    ('DH-240117', 'Cốc sứ men lam thủ công 350 ml', 'Màu lam ngọc, có quai', 129000, 0,
     'Gốm Lam Thủy', 'Star Shop', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'cup',
     now() - interval '7 days', now() - interval '4 days', now() + interval '14 days',
     array['Vỡ, mẻ', 'Nứt men', 'Sai màu', 'Thiếu phụ kiện']),
    ('DH-240088', 'Tai nghe chụp tai không dây chống ồn ANC', 'Đen nhám, bản kèm hộp cứng', 690000, 0,
     'Gốm Lam Thủy', 'Mall', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'headphones',
     now() - interval '4 days', now() - interval '1 day', now() + interval '14 days',
     array['Lỗi kết nối / âm thanh', 'Trầy xước, móp', 'Thiếu phụ kiện', 'Sai màu']),
    ('DH-240081', 'Bó hồng đỏ 20 bông gói giấy kraft', 'Giao hỏa tốc trong ngày', 450000, 0,
     'Gốm Lam Thủy', null, 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'flower',
     now() - interval '3 days', now() - interval '3 days', now() + interval '14 days',
     array['Héo, hỏng', 'Dập cánh', 'Thiếu số lượng', 'Sai mẫu bó']),
    ('DH-240064', 'Pin sạc dự phòng 20000mAh sạc nhanh PD 22.5W', 'Xanh dương nhạt, kèm cáp C', 409000, 0,
     'BESTON BATTERY', 'Mall', 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'powerbank',
     now() - interval '6 days', now() - interval '2 days', now() + interval '14 days',
     array['Không lên nguồn', 'Trầy xước, móp', 'Thiếu phụ kiện', 'Sai mẫu']),
    -- "Đồ vật bất kỳ" để giám khảo tự chụp; product_match là not_applicable.
    ('DH-FREE', 'Đồ vật bất kỳ', 'Chế độ thử cho giám khảo', 0, 0,
     'Thật Không? Demo', null, 'usr_seller_1', 'usr_buyer_1', 'Người mua demo', 'delivered', 'cup',
     now(), now(), now() + interval '14 days',
     array['Vỡ, mẻ', 'Trầy xước, móp'])
on conflict (id) do nothing;
