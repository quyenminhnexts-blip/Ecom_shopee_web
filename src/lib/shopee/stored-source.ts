import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdDailyPerformance, Order, OrderItem, OrderStatus, ShopDataSource, ShopInfo, TimeRange } from "./types";
import { vnDateKey } from "../time";

/**
 * Nguồn dữ liệu đọc số robot đã lấy về và lưu trong Supabase (SHOPEE_MODE=robot).
 * Robot chạy riêng trên máy chủ ở Việt Nam, ghi vào bảng orders và ad_daily_performance;
 * app chỉ đọc lại từ đây nên trang mở nhanh và không phải chờ Shopee.
 */
const PAGE = 1000;

export class StoredShopDataSource implements ShopDataSource {
  constructor(private db: SupabaseClient) {}

  async getShopInfo(): Promise<ShopInfo> {
    const { data, error } = await this.db.from("shopee_logins").select("shop_id, shop_name").eq("id", "main").maybeSingle();
    if (error) throw error;
    if (!data?.shop_id) throw new Error("Chưa kết nối Shopee: vào trang Kết nối shop để nhập tài khoản.");
    return { shopId: data.shop_id, name: data.shop_name ?? `Shop ${data.shop_id}`, source: "shopee" };
  }

  async getOrders(range: TimeRange): Promise<Order[]> {
    const { shopId } = await this.getShopInfo();
    const out: Order[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.db
        .from("orders")
        .select("order_sn, created_at, status, total_amount, returned, items, cancel_reason, province, buyer_id, channel")
        .eq("shop_id", shopId)
        .gte("created_at", range.from.toISOString())
        .lt("created_at", range.to.toISOString())
        .order("created_at")
        .range(from, from + PAGE - 1);
      if (error) throw error;
      for (const r of data ?? []) {
        out.push({
          orderSn: r.order_sn,
          createdAt: new Date(r.created_at),
          status: r.status as OrderStatus,
          totalAmount: Number(r.total_amount),
          returned: r.returned,
          items: (r.items ?? []) as OrderItem[],
          cancelReason: r.cancel_reason ?? undefined,
          province: r.province ?? undefined,
          buyerId: r.buyer_id ?? undefined,
          channel: (r.channel ?? undefined) as Order["channel"],
        });
      }
      if (!data || data.length < PAGE) return out;
    }
  }

  async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    const { shopId } = await this.getShopInfo();
    // Bảng quảng cáo lưu theo ngày Việt Nam; khoảng [from, to) đổi ra ngày đầu và ngày cuối.
    const fromKey = vnDateKey(range.from);
    const toKey = vnDateKey(new Date(range.to.getTime() - 1));
    const { data, error } = await this.db
      .from("ad_daily_performance")
      .select("*")
      .eq("shop_id", shopId)
      .gte("date", fromKey)
      .lte("date", toKey)
      .order("date");
    if (error) throw error;
    return (data ?? []).map((r) => ({
      campaignId: r.campaign_id,
      campaignName: r.campaign_name,
      date: r.date,
      impressions: Number(r.impressions),
      clicks: Number(r.clicks),
      expense: Number(r.expense),
      gmv: Number(r.gmv),
      orders: r.orders,
      dailyBudget: r.daily_budget === null ? null : Number(r.daily_budget),
    }));
  }
}
