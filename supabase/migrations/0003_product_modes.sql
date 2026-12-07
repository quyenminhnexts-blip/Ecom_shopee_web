-- WellNex: chế độ quảng cáo từng sản phẩm (Giữ lãi / Tăng trưởng / Xả hàng).
create table if not exists product_modes (
  shop_id text not null references shops(id) on delete cascade,
  product_name text not null,
  mode text not null check (mode in ('giu-lai', 'tang-truong', 'xa-hang')),
  updated_at timestamptz not null default now(),
  primary key (shop_id, product_name)
);
alter table product_modes enable row level security;
