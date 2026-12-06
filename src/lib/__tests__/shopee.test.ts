import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { MockShopDataSource } from "../shopee/mock-source";
import { buildAuthUrl, signRequest } from "../shopee/open-platform";
import { parseRange, toTimeRange } from "../range";
import { vnStartOfDay } from "../time";

describe("signRequest", () => {
  it("HMAC-SHA256 của chuỗi ghép, dạng hex", () => {
    const expected = createHmac("sha256", "key").update("123/api/v2/shop/get_shop_info1700000000tok456").digest("hex");
    expect(signRequest("key", [123, "/api/v2/shop/get_shop_info", 1700000000, "tok", 456])).toBe(expected);
  });

  it("link uỷ quyền có đủ tham số", () => {
    const url = new URL(buildAuthUrl({ host: "https://x", partnerId: 1, partnerKey: "k", redirectUrl: "https://app/cb", now: new Date(1_700_000_000_000) }));
    expect(url.pathname).toBe("/api/v2/shop/auth_partner");
    expect(url.searchParams.get("timestamp")).toBe("1700000000");
    expect(url.searchParams.get("redirect")).toBe("https://app/cb");
  });
});

describe("MockShopDataSource", () => {
  const now = new Date(vnStartOfDay("2026-12-06").getTime() + 15 * 3_600_000); // 15h hôm nay
  const src = new MockShopDataSource(() => now);

  it("cùng ngày luôn ra cùng số", async () => {
    const r = toTimeRange("2026-12-01", "2026-12-03");
    expect(await src.getOrders(r)).toEqual(await new MockShopDataSource(() => now).getOrders(r));
  });

  it("hôm nay không có đơn sau thời điểm hiện tại", async () => {
    const orders = await src.getOrders(toTimeRange("2026-12-06", "2026-12-06"));
    expect(orders.every((o) => o.createdAt <= now)).toBe(true);
  });

  it("quảng cáo có một dòng mỗi chiến dịch mỗi ngày", async () => {
    const ads = await src.getAdDailyPerformance(toTimeRange("2026-12-01", "2026-12-07"));
    expect(new Set(ads.map((a) => a.date)).size).toBe(6); // ngày 07 chưa tới
  });
});

describe("parseRange", () => {
  const now = new Date("2026-12-06T08:00:00Z");
  it("mặc định là hôm nay", () => {
    const r = parseRange({}, now);
    expect([r.fromKey, r.toKey, r.prevFromKey]).toEqual(["2026-12-06", "2026-12-06", "2026-12-05"]);
  });
  it("7 ngày", () => {
    const r = parseRange({ k: "7-ngay" }, now);
    expect([r.fromKey, r.days.length, r.prevFromKey, r.prevToKey]).toEqual(["2026-11-30", 7, "2026-11-23", "2026-11-29"]);
  });
  it("tuỳ chọn: đảo ngày nếu nhập ngược, không vượt quá hôm nay", () => {
    const r = parseRange({ tu: "2026-12-20", den: "2026-12-01" }, now);
    expect([r.fromKey, r.toKey]).toEqual(["2026-12-01", "2026-12-06"]);
  });
});
