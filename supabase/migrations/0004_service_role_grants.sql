-- WellNex: cho khoá máy chủ (service_role) đọc/ghi các bảng.
-- Cần khi dự án Supabase tắt "Grant API access to new tables automatically".
-- Không cấp gì cho anon/authenticated nên trình duyệt vẫn không đọc được trực tiếp.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
