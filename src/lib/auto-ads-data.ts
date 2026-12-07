import type { ShopDataSource } from "./shopee/types";
import { campaignTable, computeMetrics } from "./metrics";
import { toTimeRange } from "./range";
import { addDays, vnDateKey } from "./time";
import { CAMPAIGN_AUTO, SHOP_ROAS_TARGET, TODAY_LOG } from "./mock/shop-ops";

/** Số liệu cho màn Quảng cáo tự động: ROAS 30 ngày và chiến dịch hôm nay. */
export async function loadAutoAdsData(src: ShopDataSource, now: Date) {
  const today = vnDateKey(now);
  const [ads30, adsToday] = await Promise.all([
    src.getAdDailyPerformance(toTimeRange(addDays(today, -29), today)),
    src.getAdDailyPerformance(toTimeRange(today, today)),
  ]);
  return {
    roas30: computeMetrics([], ads30).roasGmv,
    campaigns: campaignTable(adsToday).map((c) => ({
      id: c.campaignId,
      name: c.campaignName,
      budget: adsToday.find((a) => a.campaignId === c.campaignId)?.dailyBudget ?? 0,
      spentToday: c.expense,
      roas: c.roas ?? 0,
      target: CAMPAIGN_AUTO[c.campaignId]?.target ?? SHOP_ROAS_TARGET,
      adjustments: CAMPAIGN_AUTO[c.campaignId]?.adjustments ?? 0,
      on: CAMPAIGN_AUTO[c.campaignId]?.on ?? false,
    })),
    log: TODAY_LOG,
    target: SHOP_ROAS_TARGET,
  };
}
