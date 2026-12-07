import { getShopDataSource } from "@/lib/shopee";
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
    const result = await syncShop(getShopDataSource(), db, days);
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
