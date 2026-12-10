import { ShopeeApiError, ShopeeOpenPlatformSource } from "./open-platform";
import type { AdDailyPerformance, TimeRange } from "./types";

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
const cache = new Map<string, { at: number; value: unknown }>();

export class Quantri360Source extends ShopeeOpenPlatformSource {
  private readonly q: Quantri360Config;

  constructor(cfg: Quantri360Config) {
    // Các trường Partner của Shopee không dùng tới ở đây (Quantri360 ký thay).
    super({ partnerId: 0, partnerKey: "", shopId: Number(cfg.shopId ?? 0), accessToken: "", host: QUANTRI360_BASE, fetchImpl: cfg.fetchImpl });
    this.q = cfg;
  }

  /** Chưa mua/liên kết gói Ads thì Quantri360 từ chối; khi đó coi như chưa có số quảng cáo thay vì làm sập cả màn hình. */
  override async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    try {
      return await super.getAdDailyPerformance(range);
    } catch (e) {
      if (e instanceof ShopeeApiError) return [];
      throw e;
    }
  }

  override async call<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const key = `${this.keyFor(path)}|${this.q.shopId ?? ""}|${path}|${JSON.stringify(params)}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
    const value = await this.fetchOnce<T>(path, params);
    cache.set(key, { at: Date.now(), value });
    return value;
  }

  private keyFor(path: string): string {
    return platformFor(path) === "shopee_ads" ? (this.q.adsApiKey || this.q.apiKey) : this.q.apiKey;
  }

  private async fetchOnce<T>(path: string, params: Record<string, string | number>): Promise<T> {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    if (this.q.shopId) q.set("platform_shop_id", this.q.shopId);
    const res = await (this.q.fetchImpl ?? fetch)(`${QUANTRI360_BASE}/${platformFor(path)}${path}?${q}`, {
      headers: { Authorization: `Bearer ${this.keyFor(path)}` },
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string; response?: T; data?: T };
    if (!res.ok || body.error) {
      // Lỗi của Quantri360 (vd. 403 endpoint_not_allowed, 503 upstream_busy) hoặc của Shopee đều có error + message.
      throw new ShopeeApiError(body.message || `Quantri360 trả lỗi ${res.status}`, body.error);
    }
    // Phần lớn API của Shopee bọc kết quả trong "response", nhưng một số (vd. get_shop_info) trả thẳng ở ngoài cùng.
    return (body.response ?? body.data ?? body) as T;
  }
}
