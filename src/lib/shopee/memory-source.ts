import type { AdDailyPerformance, Order, ShopDataSource, ShopInfo, TimeRange } from "./types";

/**
 * Nguồn dữ liệu đã có sẵn trong bộ nhớ: robot đọc số từ Kênh Người Bán rồi đưa vào đây,
 * để dùng lại syncShop() ghi vào Supabase giống mọi nguồn khác.
 */
export class MemoryShopDataSource implements ShopDataSource {
  constructor(
    private shop: ShopInfo,
    private orders: Order[],
    private ads: AdDailyPerformance[],
  ) {}

  async getShopInfo(): Promise<ShopInfo> {
    return this.shop;
  }

  async getOrders(range: TimeRange): Promise<Order[]> {
    return this.orders.filter((o) => o.createdAt >= range.from && o.createdAt < range.to);
  }

  async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    // Chỉ lọc theo ngày (YYYY-MM-DD) vì số liệu quảng cáo tính theo ngày.
    const from = range.from.toISOString().slice(0, 10);
    const to = range.to.toISOString().slice(0, 10);
    return this.ads.filter((a) => a.date >= from && a.date <= to);
  }
}
