import "server-only";
import { getShopDataSource } from "./shopee";
import { toTimeRange, type DashboardRange } from "./range";

/** Lấy số của kỳ đang xem và kỳ liền trước (cắt ở cùng thời điểm để so sánh công bằng). */
export async function loadPeriods(range: DashboardRange, now: Date) {
  const source = getShopDataSource();
  const cur = toTimeRange(range.fromKey, range.toKey);
  const shiftMs = range.days.length * 86_400_000;
  const prev = { from: new Date(cur.from.getTime() - shiftMs), to: new Date(Math.min(cur.to.getTime(), now.getTime()) - shiftMs) };
  const [shop, orders, ads, prevOrders, prevAds] = await Promise.all([
    source.getShopInfo(),
    source.getOrders(cur),
    source.getAdDailyPerformance(cur),
    source.getOrders(prev),
    source.getAdDailyPerformance(prev),
  ]);
  return { source, shop, orders, ads, prevOrders, prevAds };
}
