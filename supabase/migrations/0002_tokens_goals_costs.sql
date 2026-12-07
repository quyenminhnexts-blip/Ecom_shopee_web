-- WellNex: token Shopee, mục tiêu tháng, giá vốn sản phẩm.
-- Cũng chỉ máy chủ (service role) đọc/ghi; bật RLS, không tạo policy.

-- Token uỷ quyền của từng shop. Access token sống ~4 giờ, refresh token ~30 ngày.
create table if not exists shop_tokens (
  shop_id text primary key references shops(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

-- Mục tiêu từng tháng do chủ shop nhập.
create table if not exists month_goals (
  shop_id text not null references shops(id) on delete cascade,
  month text not null,                     -- YYYY-MM
  net_revenue bigint not null,             -- đồng
  max_ad_cost numeric(5,4) not null,       -- 0–1
  keep_profit numeric(5,4) not null,       -- 0–1
  updated_at timestamptz not null default now(),
  primary key (shop_id, month)
);

-- Giá vốn từng sản phẩm, đổi được theo thời điểm: dòng mới nhất có effective_from <= ngày đơn thì được dùng.
create table if not exists product_costs (
  shop_id text not null references shops(id) on delete cascade,
  product_name text not null,
  effective_from date not null,
  cost bigint not null,                    -- đồng / sản phẩm
  primary key (shop_id, product_name, effective_from)
);

alter table shop_tokens enable row level security;
alter table month_goals enable row level security;
alter table product_costs enable row level security;
