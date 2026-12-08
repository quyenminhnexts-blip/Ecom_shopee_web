-- WellNex: kết nối Shopee bằng tài khoản Kênh Người Bán (robot đăng nhập thay chủ shop).
-- Mật khẩu, mã xác minh và phiên đăng nhập đều được KHOÁ MÃ trước khi lưu (cột *_enc),
-- chìa khoá nằm ở Vercel và máy chủ robot, không nằm trong Supabase.
-- Chỉ máy chủ (service role) đọc/ghi; bật RLS, không tạo policy.

create table if not exists shopee_logins (
  id text primary key default 'main',       -- hiện mỗi app một shop; sau này nhiều người bán thì thêm dòng
  username text not null,                    -- tên đăng nhập / SĐT / email (không coi là bí mật, để hiện lên màn hình)
  password_enc text not null,                -- mật khẩu đã khoá mã
  session_enc text,                          -- phiên đăng nhập (cookie) đã khoá mã, để không phải đăng nhập lại mỗi lần
  status text not null default 'cho_robot',  -- cho_robot | dang_dang_nhap | cho_ma | da_nhap_ma | cho_email | da_ket_noi | mat_ket_noi
  status_note text,                          -- lời giải thích hiện cho chủ shop
  otp_hint text,                             -- Shopee gửi mã tới đâu, ví dụ "SĐT ****123"
  otp_enc text,                              -- mã xác minh chủ shop vừa nhập, đã khoá mã; robot dùng xong thì xoá
  otp_requested_at timestamptz,
  shop_id text,                              -- shop_id Shopee robot đọc được sau khi đăng nhập
  shop_name text,
  last_sync_at timestamptz,                  -- lần lấy số thành công gần nhất
  robot_seen_at timestamptz,                 -- robot còn sống: cập nhật mỗi lần robot ghé
  sync_requested_at timestamptz,             -- chủ shop bấm "Lấy số ngay"
  updated_at timestamptz not null default now()
);
alter table shopee_logins enable row level security;
grant select, insert, update, delete on shopee_logins to service_role;

-- Thêm chi tiết đơn để các màn Phân tích dùng được số thật.
alter table orders add column if not exists items jsonb not null default '[]'::jsonb;
alter table orders add column if not exists cancel_reason text;
alter table orders add column if not exists province text;
alter table orders add column if not exists buyer_id text;
alter table orders add column if not exists channel text;
