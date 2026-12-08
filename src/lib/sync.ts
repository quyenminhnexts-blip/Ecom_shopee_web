import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShopDataSource } from "./shopee/types";

export interface SyncResult {
  shopId: string;
  orders: number;
  ads: number;
}

/**
 * Kéo đơn và hiệu quả quảng cáo của `days` ngày gần nhất rồi ghi vào Supabase.
 * Ghi đè theo khoá chính nên chạy lại nhiều lần không bị trùng.
 * Dự kiến: 15–30 phút chạy 1 lần với days=1, mỗi đêm 1h chạy với days=7 để đối soát.
 */
export async function syncShop(source: ShopDataSource, db: SupabaseClient, days = 1, now = new Date()): Promise<SyncResult> {
  const shop = await source.getShopInfo();
  const range = { from: new Date(now.getTime() - days * 86_400_000), to: now };

  const { error: shopErr } = await db.from("shops").upsert({ id: shop.shopId, name: shop.name });
  if (shopErr) throw shopErr;

  const { data: run } = await db.from("sync_runs").insert({ shop_id: shop.shopId }).select("id").single();

  try {
    const [orders, ads] = await Promise.all([source.getOrders(range), source.getAdDailyPerformance(range)]);

    if (orders.length) {
      const { error } = await db.from("orders").upsert(
        orders.map((o) => ({
          shop_id: shop.shopId,
          order_sn: o.orderSn,
          created_at: o.createdAt.toISOString(),
          status: o.status,
          total_amount: o.totalAmount,
          returned: o.returned,
          items: o.items,
          cancel_reason: o.cancelReason ?? null,
          province: o.province ?? null,
          buyer_id: o.buyerId ?? null,
          channel: o.channel ?? null,
          synced_at: now.toISOString(),
        })),
      );
      if (error) throw error;
    }

    if (ads.length) {
      const { error } = await db.from("ad_daily_performance").upsert(
        ads.map((a) => ({
          shop_id: shop.shopId,
          campaign_id: a.campaignId,
          date: a.date,
          campaign_name: a.campaignName,
          impressions: a.impressions,
          clicks: a.clicks,
          expense: a.expense,
          gmv: a.gmv,
          orders: a.orders,
          daily_budget: a.dailyBudget,
          synced_at: now.toISOString(),
        })),
      );
      if (error) throw error;
    }

    if (run) {
      await db
        .from("sync_runs")
        .update({ status: "ok", finished_at: new Date().toISOString(), orders_upserted: orders.length, ads_upserted: ads.length })
        .eq("id", run.id);
    }
    return { shopId: shop.shopId, orders: orders.length, ads: ads.length };
  } catch (e) {
    if (run) {
      await db
        .from("sync_runs")
        .update({ status: "error", finished_at: new Date().toISOString(), error: e instanceof Error ? e.message : String(e) })
        .eq("id", run.id);
    }
    throw e;
  }
}
