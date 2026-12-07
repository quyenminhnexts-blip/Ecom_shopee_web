-- WellNex: bảng dữ liệu ban đầu.
-- Chạy file này trong Supabase (SQL Editor) hoặc bằng `supabase db push`.
-- Chỉ máy chủ (service role) đọc/ghi các bảng này; bật RLS và không tạo
-- policy nào để trình duyệt không đọc được trực tiếp.

create table if not exists shops (
  id text primary key,                 -- shop_id của Shopee (hoặc "mock-…" khi dùng dữ liệu mẫu)
  platform text not null default 'shopee',
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  shop_id text not null references shops(id) on delete cascade,
  order_sn text not null,
  created_at timestamptz not null,
  status text not null,
  total_amount bigint not null,        -- đồng
  returned boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (shop_id, order_sn)
);
create index if not exists orders_shop_created_idx on orders (shop_id, created_at);

create table if not exists ad_daily_performance (
  shop_id text not null references shops(id) on delete cascade,
  campaign_id text not null,
  date date not null,                  -- ngày theo giờ Việt Nam
  campaign_name text not null,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  expense bigint not null default 0,   -- đồng
  gmv bigint not null default 0,       -- đồng
  orders integer not null default 0,
  daily_budget bigint,                 -- null = không giới hạn
  synced_at timestamptz not null default now(),
  primary key (shop_id, campaign_id, date)
);

-- Nhật ký mỗi lần đồng bộ, để biết số được cập nhật lúc nào và có lỗi gì.
create table if not exists sync_runs (
  id bigint generated always as identity primary key,
  shop_id text references shops(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running', -- running | ok | error
  orders_upserted integer,
  ads_upserted integer,
  error text
);

alter table shops enable row level security;
alter table orders enable row level security;
alter table ad_daily_performance enable row level security;
alter table sync_runs enable row level security;
