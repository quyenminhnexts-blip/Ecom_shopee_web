import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Kết nối Supabase phía máy chủ bằng service role key.
 * Trả về null khi chưa cấu hình, để app vẫn chạy được với dữ liệu mẫu.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
