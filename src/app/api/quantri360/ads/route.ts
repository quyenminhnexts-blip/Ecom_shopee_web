import { getShopDataSource } from "@/lib/shopee";
import { Quantri360Source } from "@/lib/shopee/quantri360";
import { addDays, vnDateKey } from "@/lib/time";

/**
 * Chẩn đoán chi phí quảng cáo một ngày: GET /api/quantri360/ads?ngay=2026-12-09 (mặc định hôm qua).
 * Chỉ chủ shop đã đăng nhập gọi được; chỉ trả số tiền, không có thông tin khách.
 */
export async function GET(request: Request) {
  const src = getShopDataSource();
  if (!(src instanceof Quantri360Source)) return Response.json({ ok: false, error: "Cần SHOPEE_MODE=quantri360" }, { status: 400 });
  const q = new URL(request.url).searchParams.get("ngay");
  const day = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : addDays(vnDateKey(new Date()), -1);
  return Response.json({ ok: true, ...(await src.adsBreakdown(day)) });
}
