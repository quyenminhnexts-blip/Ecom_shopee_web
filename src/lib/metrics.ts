import type { AdDailyPerformance, Order } from "./shopee/types";
import { vnDateKey, vnHour } from "./time";

/**
 * Các chỉ số của Dashboard MVP.
 *
 * - Doanh số (GMV): tổng giá trị mọi đơn đã đặt trong kỳ.
 * - Doanh thu thuần: doanh số trừ đơn huỷ và đơn hoàn.
 * - Chi phí quảng cáo: tổng chi phí Shopee Ads.
 * - % chi phí QC: chi phí QC / doanh thu thuần.
 * - ROAS theo GMV Shopee: doanh số quảng cáo (Shopee tính) / chi phí QC.
 * - ROAS theo doanh thu thuần: doanh thu thuần / chi phí QC.
 */
export interface DashboardMetrics {
  grossSales: number;
  orderCount: number;
  cancelledAmount: number;
  cancelledCount: number;
  returnedAmount: number;
  returnedCount: number;
  netRevenue: number;
  adSpend: number;
  adGmv: number;
  /** Tỷ lệ 0–1; null khi doanh thu thuần bằng 0. */
  adCostRatio: number | null;
  /** null khi chưa tiêu đồng quảng cáo nào. */
  roasGmv: number | null;
  roasNet: number | null;
}

export function isCancelled(o: Order): boolean {
  return o.status === "CANCELLED" || o.status === "IN_CANCEL";
}

export function isReturned(o: Order): boolean {
  return !isCancelled(o) && (o.returned || o.status === "TO_RETURN");
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export function computeMetrics(orders: Order[], ads: AdDailyPerformance[]): DashboardMetrics {
  const cancelled = orders.filter(isCancelled);
  const returned = orders.filter(isReturned);
  const grossSales = sum(orders.map((o) => o.totalAmount));
  const cancelledAmount = sum(cancelled.map((o) => o.totalAmount));
  const returnedAmount = sum(returned.map((o) => o.totalAmount));
  const netRevenue = grossSales - cancelledAmount - returnedAmount;
  const adSpend = sum(ads.map((a) => a.expense));
  const adGmv = sum(ads.map((a) => a.gmv));
  return {
    grossSales,
    orderCount: orders.length,
    cancelledAmount,
    cancelledCount: cancelled.length,
    returnedAmount,
    returnedCount: returned.length,
    netRevenue,
    adSpend,
    adGmv,
    adCostRatio: ratio(adSpend, netRevenue),
    roasGmv: ratio(adGmv, adSpend),
    roasNet: ratio(netRevenue, adSpend),
  };
}

/** Thay đổi so với kỳ trước, dạng tỷ lệ (0,12 = +12%). null khi kỳ trước bằng 0. */
export function change(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return (current - previous) / previous;
}

export interface DailyPoint {
  date: string;
  netRevenue: number;
  adSpend: number;
}

/** Doanh thu thuần và chi phí QC theo từng ngày. */
export function dailySeries(days: string[], orders: Order[], ads: AdDailyPerformance[]): DailyPoint[] {
  const map = new Map(days.map((d) => [d, { date: d, netRevenue: 0, adSpend: 0 }]));
  for (const o of orders) {
    if (isCancelled(o) || isReturned(o)) continue;
    const p = map.get(vnDateKey(o.createdAt));
    if (p) p.netRevenue += o.totalAmount;
  }
  for (const a of ads) {
    const p = map.get(a.date);
    if (p) p.adSpend += a.expense;
  }
  return [...map.values()];
}

/** Doanh số cộng dồn theo giờ (24 phần tử: tới hết 0h, 1h, …, 23h). */
export function cumulativeByHour(orders: Order[]): number[] {
  const perHour = new Array<number>(24).fill(0);
  for (const o of orders) perHour[vnHour(o.createdAt)] += o.totalAmount;
  let s = 0;
  return perHour.map((v) => (s += v));
}

export interface CampaignRow {
  campaignId: string;
  campaignName: string;
  expense: number;
  gmv: number;
  orders: number;
  clicks: number;
  impressions: number;
  roas: number | null;
}

/** Gộp hiệu quả quảng cáo theo chiến dịch, chi phí cao xếp trước. */
export function campaignTable(ads: AdDailyPerformance[]): CampaignRow[] {
  const map = new Map<string, CampaignRow>();
  for (const a of ads) {
    const r =
      map.get(a.campaignId) ??
      { campaignId: a.campaignId, campaignName: a.campaignName, expense: 0, gmv: 0, orders: 0, clicks: 0, impressions: 0, roas: null };
    r.expense += a.expense;
    r.gmv += a.gmv;
    r.orders += a.orders;
    r.clicks += a.clicks;
    r.impressions += a.impressions;
    map.set(a.campaignId, r);
  }
  return [...map.values()]
    .map((r) => ({ ...r, roas: ratio(r.gmv, r.expense) }))
    .sort((a, b) => b.expense - a.expense);
}
