import { exchangeCodeForToken, SHOPEE_HOSTS } from "@/lib/shopee/open-platform";
import { saveTokens } from "@/lib/shopee/token-store";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * Shopee đưa chủ shop về đây sau khi bấm "Uỷ quyền", kèm ?code=...&shop_id=...
 * Đổi mã lấy token rồi lưu vào Supabase, sau đó chuyển về trang Kết nối shop.
 * Đường dẫn đầy đủ của trang này (…/api/shopee/callback) là "Redirect URL" khai báo trong app Shopee.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const shopId = Number(url.searchParams.get("shop_id"));
  const back = (q: string) => Response.redirect(new URL(`/ket-noi?${q}`, url), 302);
  if (!code || !Number.isInteger(shopId) || shopId <= 0) return back("loi=thieu-ma");

  const partnerId = Number(process.env.SHOPEE_PARTNER_ID);
  const partnerKey = process.env.SHOPEE_PARTNER_KEY;
  const db = getSupabaseAdmin();
  if (!partnerId || !partnerKey || !db) return back("loi=chua-cau-hinh");

  const host = process.env.SHOPEE_MODE === "live" ? SHOPEE_HOSTS.live : SHOPEE_HOSTS.sandbox;
  try {
    const tokens = await exchangeCodeForToken({ partnerId, partnerKey, host }, code, shopId);
    await saveTokens(db, shopId, tokens);
    return back("ok=1");
  } catch {
    return back("loi=khong-uy-quyen-duoc");
  }
}
