import { createHmac } from "node:crypto";
import type { AdDailyPerformance, Order, ShopDataSource, ShopInfo, TimeRange } from "./types";

/**
 * Nối Shopee Open Platform (API v2) — CHỈ CHẠY TRÊN MÁY CHỦ.
 *
 * Partner Key dùng để ký mọi lệnh gọi, tuyệt đối không đưa xuống trình duyệt.
 *
 * Trạng thái: mới có phần ký và gọi chung. Các hàm lấy đơn và quảng cáo
 * sẽ viết khi có Partner ID/Key và đã đọc tài liệu chính thức
 * (https://open.shopee.com/documents). Lúc đó kiểm tra lại tên API,
 * tham số và giới hạn (ví dụ get_order_list chỉ cho khoảng tối đa 15 ngày).
 */

export const SHOPEE_HOSTS = {
  live: "https://partner.shopeemobile.com",
  sandbox: "https://partner.test-stable.shopeemobile.com",
} as const;

export interface ShopeeConfig {
  partnerId: number;
  partnerKey: string;
  shopId: number;
  accessToken: string;
  host: string;
}

/**
 * Chữ ký HMAC-SHA256 của Shopee v2.
 * Chuỗi ký = partner_id + đường dẫn API + timestamp (+ access_token + shop_id với API cấp shop).
 */
export function signRequest(partnerKey: string, parts: (string | number)[]): string {
  return createHmac("sha256", partnerKey).update(parts.join("")).digest("hex");
}

/** Link để chủ shop bấm uỷ quyền cho app (bước 3 trong "Kết nối shop"). */
export function buildAuthUrl(opts: { host: string; partnerId: number; partnerKey: string; redirectUrl: string; now?: Date }): string {
  const path = "/api/v2/shop/auth_partner";
  const timestamp = Math.floor((opts.now ?? new Date()).getTime() / 1000);
  const sign = signRequest(opts.partnerKey, [opts.partnerId, path, timestamp]);
  const q = new URLSearchParams({ partner_id: String(opts.partnerId), timestamp: String(timestamp), sign, redirect: opts.redirectUrl });
  return `${opts.host}${path}?${q}`;
}

export class ShopeeApiError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

export class ShopeeOpenPlatformSource implements ShopDataSource {
  constructor(private readonly cfg: ShopeeConfig) {}

  /** Gọi một API cấp shop đã ký sẵn. */
  async call<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const timestamp = Math.floor(Date.now() / 1000);
    const { partnerId, partnerKey, accessToken, shopId, host } = this.cfg;
    const sign = signRequest(partnerKey, [partnerId, path, timestamp, accessToken, shopId]);
    const q = new URLSearchParams({
      partner_id: String(partnerId),
      timestamp: String(timestamp),
      access_token: accessToken,
      shop_id: String(shopId),
      sign,
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    });
    const res = await fetch(`${host}${path}?${q}`, { cache: "no-store" });
    const body = (await res.json()) as { error?: string; message?: string; response?: T };
    if (!res.ok || body.error) throw new ShopeeApiError(body.message || `Shopee trả lỗi ${res.status}`, body.error);
    return body.response as T;
  }

  async getShopInfo(): Promise<ShopInfo> {
    const r = await this.call<{ shop_name: string }>("/api/v2/shop/get_shop_info");
    return { shopId: String(this.cfg.shopId), name: r.shop_name, source: "shopee" };
  }

  async getOrders(range: TimeRange): Promise<Order[]> {
    void range;
    throw new ShopeeApiError("Chưa nối API đơn hàng: cần Partner ID/Key và đọc tài liệu get_order_list, get_order_detail.");
  }

  async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    void range;
    throw new ShopeeApiError("Chưa nối API quảng cáo: cần quyền nhóm Ads và đọc tài liệu Ads API.");
  }
}
