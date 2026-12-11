import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { MockShopDataSource } from "../shopee/mock-source";
import { buildAuthUrl, exchangeCodeForToken, ShopeeOpenPlatformSource, signRequest } from "../shopee/open-platform";
import { Quantri360Source, platformFor, shopLevelResidual } from "../shopee/quantri360";
import { parseRange, toTimeRange } from "../range";
import { vnDateKey, vnStartOfDay } from "../time";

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

describe("ShopeeOpenPlatformSource", () => {
  function fakeFetch(handler: (path: string, q: URLSearchParams) => unknown) {
    const calls: string[] = [];
    const f = (async (input: string | URL | Request) => {
      const u = new URL(String(input));
      calls.push(u.pathname);
      return new Response(JSON.stringify({ response: handler(u.pathname, u.searchParams) }), { status: 200 });
    }) as typeof fetch;
    return { f, calls };
  }
  const base = { partnerId: 1, partnerKey: "k", shopId: 2, accessToken: "t", host: "https://x" };

  it("lấy đơn: chia khoảng 15 ngày, qua các trang, rồi lấy chi tiết", async () => {
    const { f, calls } = fakeFetch((path, q) => {
      if (path.endsWith("get_order_list")) {
        const more = q.get("cursor") === "";
        return { more, next_cursor: more ? "c2" : "", order_list: [{ order_sn: more ? "A" : "B" }] };
      }
      return {
        order_list: String(q.get("order_sn_list")).split(",").map((sn) => ({
          order_sn: sn, create_time: 1_700_000_000, order_status: "COMPLETED", total_amount: 250000.4, buyer_user_id: 9,
          recipient_address: { state: "Hà Nội" }, item_list: [{ item_name: "Gối", model_quantity_purchased: 2, model_discounted_price: 125000 }],
        })),
      };
    });
    const src = new ShopeeOpenPlatformSource({ ...base, fetchImpl: f });
    const from = new Date("2026-11-01T00:00:00Z");
    const orders = await src.getOrders({ from, to: new Date(from.getTime() + 20 * 86_400_000) });
    expect(calls.filter((p) => p.endsWith("get_order_list"))).toHaveLength(4); // 2 khoảng × 2 trang
    expect(orders).toHaveLength(2);
    expect(orders[0]).toMatchObject({ orderSn: "A", totalAmount: 250000, province: "Hà Nội", buyerId: "9", status: "COMPLETED", returned: false });
    expect(orders[0].items[0]).toEqual({ name: "Gối", quantity: 2, price: 125000 });
  });

  it("quảng cáo: đổi ngày DD-MM-YYYY, lấy dư 1 ngày khi chỉ hỏi 1 ngày rồi lọc", async () => {
    const seen: URLSearchParams[] = [];
    const { f } = fakeFetch((path, q) => {
      if (path.endsWith("get_product_level_campaign_id_list")) return { has_next_page: false, campaign_list: [{ campaign_id: 7 }] };
      seen.push(q);
      return [{ campaign_list: [{ campaign_id: 7, ad_name: "QC", metrics_list: [
        { date: "01-12-2026", impression: 1, clicks: 1, expense: 10, broad_gmv: 100, broad_order: 1 },
        { date: "02-12-2026", impression: 5, clicks: 2, expense: 20.6, broad_gmv: 200, broad_order: 2 },
      ] }] }];
    });
    const src = new ShopeeOpenPlatformSource({ ...base, fetchImpl: f });
    const r = toTimeRange("2026-12-02", "2026-12-02");
    const ads = await src.getAdDailyPerformance(r);
    expect(seen[0].get("start_date")).toBe("01-12-2026");
    expect(seen[0].get("end_date")).toBe("02-12-2026");
    expect(ads).toEqual([{ campaignId: "7", campaignName: "QC", date: "2026-12-02", impressions: 5, clicks: 2, expense: 21, gmv: 200, orders: 2, dailyBudget: null }]);
  });

  it("đổi mã uỷ quyền lấy token bằng POST có chữ ký", async () => {
    let seenUrl = "", seenBody = "";
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(input);
      seenBody = String(init?.body);
      return new Response(JSON.stringify({ access_token: "a", refresh_token: "r", expire_in: 14400 }), { status: 200 });
    }) as typeof fetch;
    const now = new Date(1_700_000_000_000);
    const t = await exchangeCodeForToken({ partnerId: 1, partnerKey: "k", host: "https://x", fetchImpl: f }, "code1", 2, now);
    expect(seenUrl).toContain("/api/v2/auth/token/get?");
    expect(new URL(seenUrl).searchParams.get("sign")).toBe(signRequest("k", [1, "/api/v2/auth/token/get", 1_700_000_000]));
    expect(JSON.parse(seenBody)).toEqual({ partner_id: 1, code: "code1", shop_id: 2 });
    expect(t.expiresAt.getTime()).toBe(now.getTime() + 14_400_000);
  });
});

describe("Quantri360Source", () => {
  it("gọi đúng đường dẫn, kèm key, và chọn đúng nền tảng cho quảng cáo", async () => {
    const urls: string[] = [];
    let auth = "";
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      urls.push(String(url));
      auth = (init?.headers as Record<string, string>).Authorization;
      return new Response(JSON.stringify({ response: { shop_name: "WellNex Store" } }), { status: 200 });
    }) as unknown as typeof fetch;
    const src = new Quantri360Source({ apiKey: "q360_live_x_y", fetchImpl });
    expect((await src.getShopInfo()).name).toBe("WellNex Store");
    expect(urls[0]).toBe("https://partner.quantri360.com/v1/shopee/api/v2/shop/get_shop_info?");
    expect(auth).toBe("Bearer q360_live_x_y");
    expect(platformFor("/api/v2/ads/get_total_balance")).toBe("shopee_ads");
  });

  it("đọc được cả kết quả trả thẳng ở ngoài cùng (get_shop_info)", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ error: "", message: "", shop_name: "WellNex Store", region: "VN" }), { status: 200 })) as unknown as typeof fetch;
    expect((await new Quantri360Source({ apiKey: "k", fetchImpl }).getShopInfo()).name).toBe("WellNex Store");
  });

  it("gọi lặp lại trong vài phút chỉ tốn một lượt, và thiếu gói Ads thì trả rỗng", async () => {
    let n = 0;
    const fetchImpl = (async (url: string) => {
      n++;
      if (String(url).includes("shopee_ads")) return new Response(JSON.stringify({ error: "endpoint_not_allowed", message: "Chưa có gói" }), { status: 403 });
      return new Response(JSON.stringify({ response: { shop_name: "S" } }), { status: 200 });
    }) as unknown as typeof fetch;
    const src = new Quantri360Source({ apiKey: "k-cache", shopId: "cache-test", fetchImpl });
    await src.getShopInfo();
    await src.getShopInfo();
    expect(n).toBe(1);
    expect(await src.getAdDailyPerformance(toTimeRange("2026-12-01", "2026-12-03"))).toEqual([]);
  });

  it("quảng cáo dùng key Ads riêng, đơn hàng dùng key đơn hàng", async () => {
    const auths: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      auths.push(`${String(url).includes("shopee_ads") ? "ads" : "order"}:${(init?.headers as Record<string, string>).Authorization}`);
      return new Response(JSON.stringify({ response: {} }), { status: 200 });
    }) as unknown as typeof fetch;
    const src = new Quantri360Source({ apiKey: "KO", adsApiKey: "KA", shopId: "two-keys", fetchImpl });
    await src.call("/api/v2/order/get_order_list");
    await src.call("/api/v2/ads/get_total_balance");
    expect(auths).toEqual(["order:Bearer KO", "ads:Bearer KA"]);
  });

  it("quảng cáo: kết quả trả dạng đối tượng hoặc rỗng không làm sập", async () => {
    for (const perf of [{ campaign_list: [{ campaign_id: 1, ad_name: "A", metrics_list: [{ date: "09-12-2026", impression: 10, clicks: 2, expense: 5000, broad_gmv: 20000, broad_order: 1 }] }] }, undefined]) {
      const fetchImpl = (async (url: string) => {
        const u = String(url);
        const response = u.includes("get_product_level_campaign_id_list") ? { has_next_page: false, campaign_list: [{ campaign_id: 1 }] } : perf;
        return new Response(JSON.stringify(response === undefined ? { error: "", message: "" } : { response }), { status: 200 });
      }) as unknown as typeof fetch;
      const src = new Quantri360Source({ apiKey: "k-ads-" + String(!!perf), fetchImpl });
      const ads = await src.getAdDailyPerformance(toTimeRange("2026-12-09", "2026-12-09"));
      expect(Array.isArray(ads)).toBe(true);
      if (perf) expect(ads[0]?.expense).toBe(5000);
    }
  });

  it("cộng thêm chiến dịch Tự động chọn sản phẩm (GMS), lấy từng ngày bằng POST", async () => {
    const day = vnDateKey(new Date());
    const posts: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === "POST") {
        posts.push(String(init.body));
        return new Response(JSON.stringify({ error: "", response: { campaign_id: 99, report: { expense: 120000, impression: 100, clicks: 5, broad_gmv: 600000, broad_order: 3 } } }), { status: 200 });
      }
      if (u.includes("get_product_level_campaign_id_list")) return new Response(JSON.stringify({ response: { has_next_page: false, campaign_list: [] } }), { status: 200 });
      return new Response(JSON.stringify({ response: {} }), { status: 200 });
    }) as unknown as typeof fetch;
    const src = new Quantri360Source({ apiKey: "k-gms", shopId: "gms-test", fetchImpl });
    const ads = await src.getAdDailyPerformance(toTimeRange(day, day));
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0])).toEqual({ start_date: `${day.slice(8)}-${day.slice(5, 7)}-${day.slice(0, 4)}`, end_date: `${day.slice(8)}-${day.slice(5, 7)}-${day.slice(0, 4)}` });
    expect(ads).toHaveLength(1);
    expect(ads[0]).toMatchObject({ campaignId: "99", date: day, expense: 120000, gmv: 600000, orders: 3 });
  });

  it("quảng cáo cấp shop = tổng toàn shop trừ chiến dịch thường, theo ngày", () => {
    const product = [{ campaignId: "1", campaignName: "A", date: "2026-12-09", impressions: 100, clicks: 10, expense: 174819, gmv: 900000, orders: 2, dailyBudget: null }];
    const totals = [
      { date: "2026-12-09", expense: 206323, impressions: 150, clicks: 14, gmv: 1000000, orders: 2 },
      { date: "2026-12-08", expense: 0, impressions: 0, clicks: 0, gmv: 0, orders: 0 },
    ];
    const rows = shopLevelResidual(product, totals);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: "2026-12-09", expense: 31504, impressions: 50, clicks: 4, gmv: 100000, orders: 0 });
  });

  it("báo lỗi dễ hiểu khi Quantri360 từ chối", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ ok: false, error: "endpoint_not_allowed", message: "Không được phép" }), { status: 403 })) as unknown as typeof fetch;
    await expect(new Quantri360Source({ apiKey: "k-loi", fetchImpl }).getShopInfo()).rejects.toThrow("Không được phép");
  });
});

describe("Hàng hoàn (API Return)", () => {
  it("đổi yêu cầu trả hàng của Shopee sang kiểu chung và dịch lý do", async () => {
    const { mapReturn } = await import("../shopee/open-platform");
    const r = mapReturn({ return_sn: "R1", order_sn: "O1", create_time: 1_700_000_000, status: "ACCEPTED", reason: "DAMAGED", refund_amount: 539000.4, item: [{ name: "Ga chun" }, { name: "Gối" }] });
    expect(r).toMatchObject({ returnSn: "R1", orderSn: "O1", status: "ACCEPTED", refundAmount: 539000, reason: "Hàng hư hỏng", productName: "Ga chun (+1 sản phẩm)" });
  });

  it("đọc danh sách trả hàng qua Quantri360 và đánh dấu đơn đã hoàn", async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(String(url));
      const u = String(url);
      const body = u.includes("get_return_list")
        ? { response: { more: false, return: [{ return_sn: "R1", order_sn: "O1", create_time: Math.floor(Date.now() / 1000), status: "CLOSED", reason: "CHANGE_MIND", refund_amount: 100000, item: [{ name: "Gối" }] }] } }
        : u.includes("get_order_list")
          ? { response: { more: false, order_list: [{ order_sn: "O1" }] } }
          : { response: { order_list: [{ order_sn: "O1", create_time: Math.floor(Date.now() / 1000), order_status: "COMPLETED", total_amount: 100000, item_list: [] }] } };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;
    const src = new Quantri360Source({ apiKey: "k-returns-test", fetchImpl });
    const range = { from: new Date(Date.now() - 3 * 86_400_000), to: new Date(Date.now() + 3_600_000) };
    const returns = await src.getReturns(range);
    expect(returns).toHaveLength(1);
    expect(urls.some((u) => u.includes("/v1/shopee/api/v2/returns/get_return_list"))).toBe(true);
    const orders = await src.getOrders(range);
    expect(orders[0].returned).toBe(true);
  });

  it("dữ liệu mẫu có hàng hoàn", async () => {
    const list = await new MockShopDataSource().getReturns(toTimeRange("2020-01-01", "2099-01-01"));
    expect(list.length).toBeGreaterThan(0);
  });
});
