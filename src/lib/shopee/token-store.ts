import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { refreshAccessToken, type ShopeeTokens } from "./open-platform";

type AuthConfig = Parameters<typeof refreshAccessToken>[0];

export async function saveTokens(db: SupabaseClient, shopId: number, t: ShopeeTokens, shopName = `Shop ${shopId}`) {
  const id = String(shopId);
  const { error: e1 } = await db.from("shops").upsert({ id, name: shopName }, { ignoreDuplicates: true });
  if (e1) throw e1;
  const { error } = await db.from("shop_tokens").upsert({
    shop_id: id,
    access_token: t.accessToken,
    refresh_token: t.refreshToken,
    expires_at: t.expiresAt.toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** Trả access token còn dùng được; còn dưới 10 phút thì tự làm mới và lưu lại. Null nếu shop chưa uỷ quyền. */
export async function getValidAccessToken(db: SupabaseClient, cfg: AuthConfig, shopId: number, now = new Date()): Promise<string | null> {
  const { data, error } = await db.from("shop_tokens").select("access_token, refresh_token, expires_at").eq("shop_id", String(shopId)).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (new Date(data.expires_at).getTime() - now.getTime() > 10 * 60_000) return data.access_token as string;
  const t = await refreshAccessToken(cfg, data.refresh_token as string, shopId, now);
  await saveTokens(db, shopId, t);
  return t.accessToken;
}
