import { getShopDataSource } from "@/lib/shopee";

/**
 * Chạy thử kết nối Quantri360 (chỉ đọc). Chỉ chủ shop đã đăng nhập mới gọi được.
 * Trả về tên shop và SỐ đơn 7 ngày qua; không trả tên khách hay địa chỉ.
 * Cần SHOPEE_MODE=quantri360 và QUANTRI360_API_KEY.
 */
export async function GET() {
  try {
    const src = getShopDataSource();
    const to = new Date();
    const from = new Date(to.getTime() - 7 * 86_400_000);
    const [shop, orders] = await Promise.all([src.getShopInfo(), src.getOrders({ from, to })]);
    const byStatus: Record<string, number> = {};
    for (const o of orders) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    return Response.json({ ok: true, shop: shop.name, source: shop.source, orders7Days: orders.length, byStatus });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
