import { describe, expect, it } from "vitest";
import { campaignTable, computeMetrics, cumulativeByHour } from "../metrics";
import type { AdDailyPerformance, Order } from "../shopee/types";
import { vnStartOfDay } from "../time";
import { floorRoas, monthPace, productRoas } from "../goals";

const at = (h: number) => new Date(vnStartOfDay("2026-12-06").getTime() + h * 3_600_000);
const order = (amount: number, extra: Partial<Order> = {}): Order => ({
  orderSn: Math.random().toString(36),
  createdAt: at(10),
  status: "COMPLETED",
  totalAmount: amount,
  returned: false,
  items: [],
  ...extra,
});
const ad = (expense: number, gmv: number, campaignId = "a"): AdDailyPerformance => ({
  campaignId,
  campaignName: campaignId,
  date: "2026-12-06",
  impressions: 0,
  clicks: 0,
  expense,
  gmv,
  orders: 0,
  dailyBudget: null,
});

describe("computeMetrics", () => {
  it("doanh thu thuần = doanh số trừ huỷ và hoàn", () => {
    const m = computeMetrics(
      [order(1_000_000), order(500_000, { status: "CANCELLED" }), order(300_000, { returned: true }), order(200_000, { status: "TO_RETURN" })],
      [ad(100_000, 800_000)],
    );
    expect(m.grossSales).toBe(2_000_000);
    expect(m.cancelledAmount).toBe(500_000);
    expect(m.returnedAmount).toBe(500_000);
    expect(m.netRevenue).toBe(1_000_000);
    expect(m.adCostRatio).toBeCloseTo(0.1);
    expect(m.roasGmv).toBeCloseTo(8);
    expect(m.roasNet).toBeCloseTo(10);
  });

  it("không chia cho 0", () => {
    const m = computeMetrics([], []);
    expect(m.adCostRatio).toBeNull();
    expect(m.roasGmv).toBeNull();
    expect(m.roasNet).toBeNull();
  });

  it("đơn huỷ có cờ hoàn chỉ bị trừ một lần", () => {
    const m = computeMetrics([order(100, { status: "CANCELLED", returned: true })], []);
    expect(m.netRevenue).toBe(0);
    expect(m.returnedCount).toBe(0);
  });
});

describe("cumulativeByHour", () => {
  it("cộng dồn theo giờ Việt Nam", () => {
    const c = cumulativeByHour([order(100, { createdAt: at(0.5) }), order(200, { createdAt: at(9.2) })]);
    expect(c[0]).toBe(100);
    expect(c[8]).toBe(100);
    expect(c[9]).toBe(300);
    expect(c[23]).toBe(300);
  });
});

describe("campaignTable", () => {
  it("gộp theo chiến dịch, chi phí cao xếp trước", () => {
    const rows = campaignTable([ad(100, 500, "a"), ad(300, 900, "b"), ad(100, 300, "a")]);
    expect(rows.map((r) => r.campaignId)).toEqual(["b", "a"]);
    expect(rows[1].roas).toBeCloseTo(4);
  });
});

import { cancelReasons, paretoCount, productTable } from "../analytics";

describe("analytics", () => {
  it("bảng sản phẩm bỏ đơn huỷ, tính tỷ trọng và nhóm 80%", () => {
    const o = (name: string, amount: number, extra: Partial<Order> = {}) => order(amount, { items: [{ name, quantity: 1, price: amount }], ...extra });
    const rows = productTable([o("A", 800), o("B", 150), o("C", 50), o("A", 999, { status: "CANCELLED", cancelReason: "Hết hàng" })]);
    expect(rows.map((r) => r.name)).toEqual(["A", "B", "C"]);
    expect(rows[0].share).toBeCloseTo(0.8);
    expect(paretoCount(rows)).toBe(1);
    expect(cancelReasons([o("A", 999, { status: "CANCELLED", cancelReason: "Hết hàng" })])).toEqual([{ reason: "Hết hàng", count: 1, amount: 999 }]);
  });
});


describe("goals", () => {
  it("tính ROAS hoà vốn và giữ lãi", () => {
    const r = productRoas(200_000, 80_000, { maxAdCost: 0.3, keepProfit: 0.15 });
    expect(r.marginBeforeAds).toBe(77_000);
    expect(r.breakEven).toBeCloseTo(1.08 / 0.385, 3);
    expect(r.keepProfit).toBeCloseTo(1.08 / 0.235, 3);
    expect(floorRoas(r, "tang-truong")).toBeCloseTo((1.08 / 0.385) * 1.2, 3);
  });
  it("trần chi phí QC kéo ROAS lên", () => {
    const r = productRoas(200_000, 80_000, { maxAdCost: 0.1, keepProfit: 0.05 });
    expect(r.keepProfit).toBeCloseTo(10.8, 3);
  });
  it("giá không đủ bù vốn thì không có ROAS", () => {
    const r = productRoas(100_000, 90_000, { maxAdCost: 0.2, keepProfit: 0.1 });
    expect(r.breakEven).toBeNull();
    expect(floorRoas(r, "xa-hang")).toBeNull();
  });
  it("nhịp tháng", () => {
    const p = monthPace({ month: "2026-12", netRevenue: 300_000_000, maxAdCost: 0.15, keepProfit: 0.1 }, { netRevenue: 40_000_000, adSpend: 6_000_000 }, 6, 31);
    expect(p.adBudget).toBe(45_000_000);
    expect(p.suggest).toBe("tang-truong");
  });
});
