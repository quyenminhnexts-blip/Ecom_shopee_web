import { getShopDataSource } from "@/lib/shopee";
import { SHOPEE_HOSTS } from "@/lib/shopee/open-platform";
import { getValidAccessToken } from "@/lib/shopee/token-store";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { syncShop } from "@/lib/sync";

/**
 * Tác vụ nền: kéo số từ nguồn dữ liệu và ghi vào Supabase.
 *
 * Gọi bằng: GET /api/sync?days=1  kèm header  Authorization: Bearer <CRON_SECRET>
 * Bộ hẹn giờ (Vercel Cron, GitHub Actions, cron trên máy chủ…) gọi 15–30 phút một lần,
 * và mỗi đêm 1h gọi với days=7 để đối soát.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, error: "Không có quyền" }, { status: 401 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return Response.json({ ok: false, error: "Chưa cấu hình SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY" }, { status: 503 });
  }

  const daysParam = Number(new URL(request.url).searchParams.get("days") ?? 1);
  const days = Number.isFinite(daysParam) ? Math.min(Math.max(Math.round(daysParam), 1), 30) : 1;

  try {
    // Chế độ Shopee: ưu tiên token đã lưu (tự làm mới khi sắp hết hạn); chưa có thì dùng SHOPEE_ACCESS_TOKEN trong .env.
    let accessToken: string | undefined;
    const mode = process.env.SHOPEE_MODE;
    if ((mode === "live" || mode === "sandbox") && process.env.SHOPEE_PARTNER_ID && process.env.SHOPEE_PARTNER_KEY && process.env.SHOPEE_SHOP_ID) {
      accessToken =
        (await getValidAccessToken(
          db,
          { partnerId: Number(process.env.SHOPEE_PARTNER_ID), partnerKey: process.env.SHOPEE_PARTNER_KEY, host: SHOPEE_HOSTS[mode] },
          Number(process.env.SHOPEE_SHOP_ID),
        )) ?? undefined;
    }
    const result = await syncShop(getShopDataSource({ accessToken }), db, days);
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
