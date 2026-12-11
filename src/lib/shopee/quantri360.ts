import { ShopeeApiError, ShopeeOpenPlatformSource } from "./open-platform";
import { addDays, eachDay, vnDateKey } from "../time";
import type { AdDailyPerformance, Order, TimeRange } from "./types";

/**
 * Lấy dữ liệu Shopee qua Quantri360 (nhà cung cấp trung gian đã được Shopee cấp quyền) — CHỈ CHẠY TRÊN MÁY CHỦ.
 *
 * Quantri360 nhận đúng đường dẫn API của Shopee, tự ký và trả nguyên văn kết quả của Shopee,
 * nên ta dùng lại toàn bộ phần đọc đơn/quảng cáo của ShopeeOpenPlatformSource, chỉ đổi cách gọi:
 *   /api/v2/order/...  ->  https://partner.quantri360.com/v1/shopee/api/v2/order/...
 *   /api/v2/ads/...    ->  https://partner.quantri360.com/v1/shopee_ads/api/v2/ads/...
 * Xác thực bằng API key (Bearer). Key chỉ đọc, không bao giờ in ra log hay trả về trình duyệt.
 */

export const QUANTRI360_BASE = "https://partner.quantri360.com/v1";

export interface Quantri360Config {
  apiKey: string;
  /** Key riêng cho quảng cáo, nếu anh tạo key Ads tách khỏi key đơn hàng; bỏ trống thì dùng chung apiKey. */
  adsApiKey?: string;
  /** Chỉ cần khi tài khoản Quantri360 nối nhiều shop. */
  shopId?: string;
  fetchImpl?: typeof fetch;
}

/** Mỗi sản phẩm Shopee là một "nền tảng" riêng ở Quantri360; gọi sai nền tảng sẽ bị 403. */
export function platformFor(path: string): "shopee" | "shopee_ads" {
  return path.startsWith("/api/v2/ads/") ? "shopee_ads" : "shopee";
}

/** Giữ kết quả vài phút để mỗi lần mở trang không tốn thêm lượt gọi (gói Order chỉ có 20.000 lượt/tháng). */
const CACHE_MS = 5 * 60_000;
const cache = new Map<string, { at: number; value: unknown; ttl: number }>();

/** Quảng cáo "Tự động chọn sản phẩm (cấp shop)" của Shopee = chiến dịch GMS (GMV Max); API này riêng, không nằm trong danh sách chiến dịch thường. */
export const GMS_CAMPAIGN_NAME = "Tự động chọn sản phẩm (cấp shop)";
export const SHOP_LEVEL_NAME = "Quảng cáo cấp shop (tự động chọn sản phẩm, hiển thị shop, livestream)";

function toShopeeDate(key: string): string {
  return `${key.slice(8, 10)}-${key.slice(5, 7)}-${key.slice(0, 4)}`;
}

interface CpcRaw {
  date: string;
  expense?: number;
  impression?: number;
  clicks?: number;
  broad_gmv?: number;
  broad_order?: number;
}
interface CpcDay {
  date: string;
  expense: number;
  impressions: number;
  clicks: number;
  gmv: number;
  orders: number;
}

/** Quảng cáo cấp shop (tự động chọn sản phẩm, hiển thị shop, livestream) = tổng toàn shop trừ đi các chiến dịch thường, theo từng ngày. */
export function shopLevelResidual(product: AdDailyPerformance[], totals: CpcDay[]): AdDailyPerformance[] {
  const out: AdDailyPerformance[] = [];
  for (const t of totals) {
    const mine = product.filter((p) => p.date === t.date);
    const sum = (f: (p: AdDailyPerformance) => number) => mine.reduce((n, p) => n + f(p), 0);
    const expense = t.expense - sum((p) => p.expense);
    if (expense <= 0) continue; // lệch nhỏ do làm tròn hoặc dữ liệu cập nhật chậm: bỏ qua
    out.push({
      campaignId: "shop-level",
      campaignName: SHOP_LEVEL_NAME,
      date: t.date,
      impressions: Math.max(0, t.impressions - sum((p) => p.impressions)),
      clicks: Math.max(0, t.clicks - sum((p) => p.clicks)),
      expense,
      gmv: Math.max(0, t.gmv - sum((p) => p.gmv)),
      orders: Math.max(0, t.orders - sum((p) => p.orders)),
      dailyBudget: null,
    });
  }
  return out;
}

interface GmsReport {
  expense: number;
  impression: number;
  clicks: number;
  broad_gmv: number;
  broad_order: number;
}

/** Yêu cầu đã được chấp nhận hoặc đã đóng (hoàn tiền xong) thì trừ khỏi doanh thu thuần; đang chờ phán xử thì chưa trừ. */
const REFUNDED_STATUS = new Set(["ACCEPTED", "CLOSED"]);

export class Quantri360Source extends ShopeeOpenPlatformSource {
  private readonly q: Quantri360Config;

  constructor(cfg: Quantri360Config) {
    // Các trường Partner của Shopee không dùng tới ở đây (Quantri360 ký thay).
    super({ partnerId: 0, partnerKey: "", shopId: Number(cfg.shopId ?? 0), accessToken: "", host: QUANTRI360_BASE, fetchImpl: cfg.fetchImpl });
    this.q = cfg;
  }

  /**
   * Đơn hàng + đánh dấu đơn đã hoàn tiền theo API Return (Shopee chỉ báo "TO_RETURN" khi đang trả, không báo đơn đã trả xong).
   * Yêu cầu trả hàng tạo SAU đơn nên lấy từ đầu kỳ tới hiện tại. Lỗi API Return thì bỏ qua, vẫn dùng trạng thái đơn.
   */
  override async getOrders(range: TimeRange): Promise<Order[]> {
    const orders = await super.getOrders(range);
    if (!orders.length) return orders;
    let returns;
    try {
      returns = await this.getReturns({ from: range.from, to: new Date() });
    } catch (e) {
      if (e instanceof ShopeeApiError) return orders;
      throw e;
    }
    const refunded = new Set(returns.filter((r) => REFUNDED_STATUS.has(r.status)).map((r) => r.orderSn));
    return orders.map((o) => (refunded.has(o.orderSn) ? { ...o, returned: true } : o));
  }

  /**
   * Quảng cáo = chiến dịch thường (nhóm/đơn) + chiến dịch GMS (Tự động chọn sản phẩm cấp shop).
   * Chưa mua/liên kết gói Ads thì Quantri360 từ chối; khi đó coi như chưa có số quảng cáo thay vì làm sập cả màn hình.
   */
  override async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    const safe = async <T>(f: () => Promise<T[]>): Promise<T[]> => {
      try {
        return await f();
      } catch (e) {
        if (e instanceof ShopeeApiError) return [];
        throw e;
      }
    };
    const product = await safe(() => super.getAdDailyPerformance(range));
    // Số tổng chuẩn của Shopee là "CPC toàn shop theo ngày" (đã gồm chiến dịch tự động cấp shop, quảng cáo shop, livestream).
    // Phần chênh so với các chiến dịch thường chính là nhóm quảng cáo cấp shop; lấy bằng hiệu thì chỉ tốn 1 lượt gọi cho cả tháng.
    const totals = await safe(() => this.getAllCpcDaily(range));
    if (totals.length) return [...product, ...shopLevelResidual(product, totals)];
    // API tổng không dùng được thì quay về lấy riêng chiến dịch GMS từng ngày.
    const gms = await safe(() => this.getGmsDaily(range));
    return [...product, ...gms];
  }

  /** Tổng CPC toàn shop theo ngày, chia tối đa 31 ngày/lần (giới hạn của Shopee). */
  private async getAllCpcDaily(range: TimeRange): Promise<CpcDay[]> {
    const today = vnDateKey(new Date());
    const first = vnDateKey(range.from);
    const last = vnDateKey(new Date(range.to.getTime() - 1));
    const end = last > today ? today : last;
    if (end < first) return [];
    const days = eachDay(first, end);
    const out: CpcDay[] = [];
    for (let i = 0; i < days.length; i += 30) {
      const chunk = days.slice(i, i + 30);
      // Shopee không cho start = end, nên khoảng 1 ngày thì lấy thêm ngày trước đó rồi lọc.
      const start = chunk.length === 1 ? addDays(chunk[0], -1) : chunk[0];
      const r = await this.call<CpcRaw[]>("/api/v2/ads/get_all_cpc_ads_daily_performance", {
        start_date: toShopeeDate(start),
        end_date: toShopeeDate(chunk[chunk.length - 1]),
      });
      for (const x of Array.isArray(r) ? r : []) {
        const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(x.date);
        const date = m ? `${m[3]}-${m[2]}-${m[1]}` : x.date;
        if (!chunk.includes(date)) continue;
        out.push({ date, expense: Math.round(x.expense ?? 0), impressions: x.impression ?? 0, clicks: x.clicks ?? 0, gmv: Math.round(x.broad_gmv ?? 0), orders: x.broad_order ?? 0 });
      }
    }
    return out;
  }

  /** GMS chỉ trả tổng cho cả khoảng, nên lấy từng ngày một. Ngày đã qua đổi rất ít nên nhớ lâu để đỡ tốn lượt gọi (gói Ads 6.000 lượt/tháng). */
  private async getGmsDaily(range: TimeRange): Promise<AdDailyPerformance[]> {
    const today = vnDateKey(new Date());
    const first = vnDateKey(range.from);
    const last = vnDateKey(new Date(range.to.getTime() - 1));
    const end = last > today ? today : last;
    if (end < first) return [];
    const out: AdDailyPerformance[] = [];
    for (const day of eachDay(first, end)) {
      const ttl = day >= addDays(today, -2) ? CACHE_MS : 7 * 24 * 3_600_000; // gần đây: 5 phút; cũ: 7 ngày
      const d = toShopeeDate(day);
      const r = await this.cached<{ campaign_id?: number; report?: GmsReport }>(
        "POST",
        "/api/v2/ads/get_gms_campaign_performance",
        {},
        { start_date: d, end_date: d },
        ttl,
      ).catch((e) => {
        if (e instanceof ShopeeApiError) return null;
        throw e;
      });
      const m = r?.report;
      if (!m || !(m.expense > 0 || m.impression > 0)) continue;
      out.push({
        campaignId: String(r?.campaign_id ?? "gms"),
        campaignName: GMS_CAMPAIGN_NAME,
        date: day,
        impressions: m.impression ?? 0,
        clicks: m.clicks ?? 0,
        expense: Math.round(m.expense ?? 0),
        gmv: Math.round(m.broad_gmv ?? 0),
        orders: m.broad_order ?? 0,
        dailyBudget: null,
      });
    }
    return out;
  }

  /**
   * Chẩn đoán chi phí quảng cáo một ngày, tách theo từng nguồn, để đối chiếu với Seller Centre.
   * Chỉ trả số tiền (không có thông tin khách). Mỗi phần lỗi thì ghi lỗi riêng, không làm hỏng phần khác.
   */
  async adsBreakdown(day: string) {
    const part = async <T>(f: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> => {
      try {
        return { ok: true, value: await f() };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    };
    const range = { from: new Date(Date.parse(`${day}T00:00:00+07:00`)), to: new Date(Date.parse(`${day}T00:00:00+07:00`) + 86_400_000) };
    const product = await part(async () => (await super.getAdDailyPerformance(range)).reduce((n, a) => n + a.expense, 0));
    const gms = await part(async () => (await this.getGmsDaily(range)).reduce((n, a) => n + a.expense, 0));
    // API "toàn shop theo ngày" không cho start = end nên lấy thêm ngày hôm trước rồi chọn đúng ngày.
    const allCpc = await part(async () => {
      const r = await this.call<{ date: string; expense: number }[]>("/api/v2/ads/get_all_cpc_ads_daily_performance", {
        start_date: toShopeeDate(addDays(day, -1)),
        end_date: toShopeeDate(day),
      });
      const row = (Array.isArray(r) ? r : []).find((x) => x.date === toShopeeDate(day));
      return Math.round(row?.expense ?? 0);
    });
    return { day, chiPhiChienDichThuong: product, chiPhiTuDongChonSanPham: gms, tongCpcToanShop: allCpc };
  }

  override async call<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    return this.cached<T>("GET", path, params, undefined, CACHE_MS);
  }

  private async cached<T>(method: "GET" | "POST", path: string, params: Record<string, string | number>, body: unknown, ttl: number): Promise<T> {
    const key = `${this.keyFor(path)}|${this.q.shopId ?? ""}|${method}|${path}|${JSON.stringify(params)}|${JSON.stringify(body ?? null)}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < hit.ttl) return hit.value as T;
    const value = await this.fetchOnce<T>(method, path, params, body);
    cache.set(key, { at: Date.now(), value, ttl });
    return value;
  }

  private keyFor(path: string): string {
    return platformFor(path) === "shopee_ads" ? (this.q.adsApiKey || this.q.apiKey) : this.q.apiKey;
  }

  private async fetchOnce<T>(method: "GET" | "POST", path: string, params: Record<string, string | number>, body?: unknown): Promise<T> {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    if (this.q.shopId) q.set("platform_shop_id", this.q.shopId);
    const res = await (this.q.fetchImpl ?? fetch)(`${QUANTRI360_BASE}/${platformFor(path)}${path}?${q}`, {
      method,
      headers: { Authorization: `Bearer ${this.keyFor(path)}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const out = (await res.json().catch(() => ({}))) as { error?: string; message?: string; response?: T; data?: T };
    if (!res.ok || out.error) {
      // Lỗi của Quantri360 (vd. 403 endpoint_not_allowed, 503 upstream_busy) hoặc của Shopee đều có error + message.
      throw new ShopeeApiError(out.message || `Quantri360 trả lỗi ${res.status}`, out.error);
    }
    // Phần lớn API của Shopee bọc kết quả trong "response", nhưng một số (vd. get_shop_info) trả thẳng ở ngoài cùng.
    return (out.response ?? out.data ?? out) as T;
  }
}
