import { createHmac } from "node:crypto";
import { addDays, eachDay, vnDateKey } from "../time";
import type { AdDailyPerformance, Order, OrderStatus, ReturnRequest, ReturnRequestStatus, ShopDataSource, ShopInfo, TimeRange } from "./types";

/**
 * Nối Shopee Open Platform (API v2) — CHỈ CHẠY TRÊN MÁY CHỦ.
 *
 * Partner Key dùng để ký mọi lệnh gọi, tuyệt đối không đưa xuống trình duyệt.
 *
 * Trạng thái: đã viết đủ phần ký, đổi/làm mới token, lấy đơn và quảng cáo theo tài liệu
 * Shopee, nhưng CHƯA chạy thử với Shopee thật (chưa có Partner ID/Key). Khi có khoá,
 * chạy thử ở chế độ sandbox và đối chiếu lại tên trường với https://open.shopee.com/documents.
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
  /** Chỉ dùng khi viết test. */
  fetchImpl?: typeof fetch;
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

export interface ShopeeTokens {
  accessToken: string;
  refreshToken: string;
  /** Thời điểm access token hết hạn (khoảng 4 giờ sau khi cấp). */
  expiresAt: Date;
}

type AuthConfig = Pick<ShopeeConfig, "partnerId" | "partnerKey" | "host" | "fetchImpl">;

async function postAuth(cfg: AuthConfig, path: string, body: Record<string, unknown>, now: Date): Promise<ShopeeTokens> {
  const timestamp = Math.floor(now.getTime() / 1000);
  const sign = signRequest(cfg.partnerKey, [cfg.partnerId, path, timestamp]);
  const q = new URLSearchParams({ partner_id: String(cfg.partnerId), timestamp: String(timestamp), sign });
  const res = await (cfg.fetchImpl ?? fetch)(`${cfg.host}${path}?${q}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ partner_id: cfg.partnerId, ...body }),
    cache: "no-store",
  });
  const r = (await res.json()) as { error?: string; message?: string; access_token?: string; refresh_token?: string; expire_in?: number };
  if (!res.ok || r.error || !r.access_token || !r.refresh_token) throw new ShopeeApiError(r.message || `Shopee trả lỗi ${res.status}`, r.error);
  return { accessToken: r.access_token, refreshToken: r.refresh_token, expiresAt: new Date(now.getTime() + (r.expire_in ?? 14_400) * 1000) };
}

/** Đổi mã uỷ quyền (code, dùng một lần, hết hạn sau 10 phút) lấy token. */
export function exchangeCodeForToken(cfg: AuthConfig, code: string, shopId: number, now = new Date()) {
  return postAuth(cfg, "/api/v2/auth/token/get", { code, shop_id: shopId }, now);
}

/** Làm mới token. Access token sống ~4 giờ; mỗi lần làm mới sẽ ra refresh token mới nên phải lưu lại. */
export function refreshAccessToken(cfg: AuthConfig, refreshToken: string, shopId: number, now = new Date()) {
  return postAuth(cfg, "/api/v2/auth/access_token/get", { refresh_token: refreshToken, shop_id: shopId }, now);
}

const KNOWN_STATUS = new Set<OrderStatus>(["UNPAID", "READY_TO_SHIP", "PROCESSED", "SHIPPED", "TO_CONFIRM_RECEIVE", "COMPLETED", "IN_CANCEL", "CANCELLED", "TO_RETURN"]);

function mapStatus(s: string): OrderStatus {
  if (KNOWN_STATUS.has(s as OrderStatus)) return s as OrderStatus;
  if (s === "INVOICE_PENDING" || s === "PENDING") return "UNPAID";
  return "PROCESSED";
}

interface RawOrder {
  order_sn: string;
  create_time: number;
  order_status: string;
  total_amount?: number;
  buyer_user_id?: number;
  cancel_reason?: string;
  recipient_address?: { state?: string; city?: string };
  item_list?: { item_name: string; model_quantity_purchased: number; model_discounted_price: number }[];
}

const DETAIL_FIELDS = "buyer_user_id,recipient_address,item_list,total_amount,cancel_reason";
const DAY_MS = 86_400_000;

/** Chuyển một đơn của Shopee sang kiểu chung của WellNex. */
export function mapOrder(o: RawOrder): Order {
  const status = mapStatus(o.order_status);
  return {
    orderSn: o.order_sn,
    createdAt: new Date(o.create_time * 1000),
    status,
    totalAmount: Math.round(o.total_amount ?? 0),
    // Đơn đã chuyển sang trả hàng. Đơn trả hàng đã hoàn tất sau đó cần API returns để biết chính xác (làm khi có khoá).
    returned: status === "TO_RETURN",
    items: (o.item_list ?? []).map((i) => ({ name: i.item_name, quantity: i.model_quantity_purchased, price: Math.round(i.model_discounted_price) })),
    cancelReason: o.cancel_reason || undefined,
    province: o.recipient_address?.state || undefined,
    buyerId: o.buyer_user_id ? String(o.buyer_user_id) : undefined,
  };
}

/** Shopee trả ngày dạng DD-MM-YYYY; đổi về YYYY-MM-DD. */
function toDateKey(s: string): string {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
}
function toShopeeDate(key: string): string {
  return `${key.slice(8, 10)}-${key.slice(5, 7)}-${key.slice(0, 4)}`;
}

interface RawReturn {
  return_sn: string;
  order_sn: string;
  create_time: number;
  status: string;
  reason?: string;
  text_reason?: string;
  refund_amount?: number;
  item?: { name?: string; item_name?: string }[];
}

const KNOWN_RETURN_STATUS = new Set<ReturnRequestStatus>(["REQUESTED", "ACCEPTED", "PROCESSING", "JUDGING", "SELLER_DISPUTE", "CLOSED", "CANCELLED"]);

/** Lý do trả hàng của Shopee (mã tiếng Anh) -> tiếng Việt dễ hiểu. Mã lạ thì giữ lời khách ghi. */
const RETURN_REASON_VI: Record<string, string> = {
  NOT_RECEIPT: "Chưa nhận được hàng",
  NONRECEIPT: "Chưa nhận được hàng",
  WRONG_ITEM: "Giao sai hàng",
  ITEM_WRONGDAMAGED: "Hàng sai hoặc hư hỏng",
  DAMAGED: "Hàng hư hỏng",
  DIFFERENT_DESCRIPTION: "Khác mô tả",
  NOT_AS_DESCRIBED: "Khác mô tả",
  MISSING_ITEM: "Thiếu hàng",
  FAKE: "Nghi hàng giả",
  CHANGE_MIND: "Khách đổi ý",
  PHYSICAL_DMG: "Hàng hư hỏng",
  FUNCTIONAL_DMG: "Hàng lỗi, không dùng được",
  BUYER_NOT_RECEIVED: "Chưa nhận được hàng",
};

/** Chuyển một yêu cầu trả hàng của Shopee sang kiểu chung của WellNex. */
export function mapReturn(r: RawReturn): ReturnRequest {
  const status = KNOWN_RETURN_STATUS.has(r.status as ReturnRequestStatus) ? (r.status as ReturnRequestStatus) : "REQUESTED";
  const code = (r.reason ?? "").toUpperCase();
  const first = r.item?.[0];
  const extra = (r.item?.length ?? 0) > 1 ? ` (+${r.item!.length - 1} sản phẩm)` : "";
  return {
    returnSn: r.return_sn,
    orderSn: r.order_sn,
    createdAt: new Date(r.create_time * 1000),
    status,
    refundAmount: Math.round(r.refund_amount ?? 0),
    reason: RETURN_REASON_VI[code] ?? (r.text_reason || r.reason || "Không rõ"),
    productName: `${first?.name ?? first?.item_name ?? "Sản phẩm"}${extra}`,
  };
}

export class ShopeeOpenPlatformSource implements ShopDataSource {
  constructor(protected readonly cfg: ShopeeConfig) {}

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
    const res = await (this.cfg.fetchImpl ?? fetch)(`${host}${path}?${q}`, { cache: "no-store" });
    const body = (await res.json()) as { error?: string; message?: string; response?: T };
    if (!res.ok || body.error) throw new ShopeeApiError(body.message || `Shopee trả lỗi ${res.status}`, body.error);
    return body.response as T;
  }

  async getShopInfo(): Promise<ShopInfo> {
    const r = await this.call<{ shop_name: string }>("/api/v2/shop/get_shop_info");
    return { shopId: String(this.cfg.shopId), name: r.shop_name, source: "shopee" };
  }

  /** Lấy đơn tạo trong khoảng: chia mỗi lần ≤15 ngày (giới hạn của Shopee), rồi lấy chi tiết từng 50 đơn. */
  async getOrders(range: TimeRange): Promise<Order[]> {
    const sns = new Set<string>();
    for (let from = range.from.getTime(); from < range.to.getTime(); from += 15 * DAY_MS) {
      const to = Math.min(from + 15 * DAY_MS, range.to.getTime());
      let cursor = "";
      for (;;) {
        const r = await this.call<{ more: boolean; next_cursor: string; order_list: { order_sn: string }[] }>("/api/v2/order/get_order_list", {
          time_range_field: "create_time",
          time_from: Math.floor(from / 1000),
          time_to: Math.floor(to / 1000),
          page_size: 100,
          cursor,
        });
        for (const o of r.order_list ?? []) sns.add(o.order_sn);
        if (!r.more || !r.next_cursor) break;
        cursor = r.next_cursor;
      }
    }
    const all = [...sns];
    const out: Order[] = [];
    for (let i = 0; i < all.length; i += 50) {
      const r = await this.call<{ order_list: RawOrder[] }>("/api/v2/order/get_order_detail", {
        order_sn_list: all.slice(i, i + 50).join(","),
        response_optional_fields: DETAIL_FIELDS,
      });
      out.push(...(r.order_list ?? []).map(mapOrder));
    }
    return out.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /** Lấy yêu cầu trả hàng tạo trong khoảng: chia mỗi lần ≤15 ngày (giới hạn của Shopee), mỗi trang 100 yêu cầu. */
  async getReturns(range: TimeRange): Promise<ReturnRequest[]> {
    const out = new Map<string, ReturnRequest>();
    const end = Math.min(range.to.getTime(), Date.now());
    for (let from = range.from.getTime(); from < end; from += 15 * DAY_MS) {
      const to = Math.min(from + 15 * DAY_MS, end);
      for (let page = 0; ; page++) {
        const r = await this.call<{ more?: boolean; return?: RawReturn[]; returns?: RawReturn[] }>("/api/v2/returns/get_return_list", {
          page_no: page,
          page_size: 100,
          create_time_from: Math.floor(from / 1000),
          create_time_to: Math.floor(to / 1000),
        });
        for (const x of r?.return ?? r?.returns ?? []) out.set(x.return_sn, mapReturn(x));
        if (!r?.more) break;
      }
    }
    return [...out.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  /**
   * Hiệu quả quảng cáo sản phẩm theo ngày. Shopee không cho lấy khoảng đúng 1 ngày
   * và không quá 1 tháng, nên lấy dư một ngày rồi lọc lại.
   * Chưa lấy ngân sách ngày (dailyBudget = null) cho tới khi nối API cài đặt chiến dịch.
   */
  async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    const firstKey = vnDateKey(range.from);
    const lastKey = vnDateKey(new Date(range.to.getTime() - 1));
    if (lastKey < firstKey) return [];
    const today = vnDateKey(new Date());
    const endKey = lastKey > today ? today : lastKey;
    if (endKey < firstKey) return [];

    const ids: number[] = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await this.call<{ has_next_page: boolean; campaign_list: { campaign_id: number }[] }>("/api/v2/ads/get_product_level_campaign_id_list", {
        ad_type: "all",
        offset,
        limit: 1000,
      });
      ids.push(...(r.campaign_list ?? []).map((c) => c.campaign_id));
      if (!r.has_next_page) break;
    }
    if (!ids.length) return [];

    const days = eachDay(firstKey, endKey);
    const out: AdDailyPerformance[] = [];
    for (let d = 0; d < days.length; d += 30) {
      const chunk = days.slice(d, d + 30);
      const start = chunk.length === 1 ? addDays(chunk[0], -1) : chunk[0];
      const end = chunk[chunk.length - 1];
      for (let i = 0; i < ids.length; i += 100) {
        const r = await this.call<
          {
            campaign_list: {
              campaign_id: number;
              ad_name: string;
              metrics_list: { date: string; impression: number; clicks: number; expense: number; broad_gmv: number; broad_order: number }[];
            }[];
          }[]
        >("/api/v2/ads/get_product_campaign_daily_performance", {
          start_date: toShopeeDate(start),
          end_date: toShopeeDate(end),
          campaign_id_list: ids.slice(i, i + 100).join(","),
        });
        // Tài liệu Shopee ghi là danh sách theo shop, nhưng có nơi trả một đối tượng; chấp nhận cả hai (và rỗng).
        const shops = Array.isArray(r) ? r : r && typeof r === "object" ? [r as (typeof r)[number]] : [];
        for (const shop of shops) {
          for (const c of shop.campaign_list ?? []) {
            for (const m of c.metrics_list ?? []) {
              const date = toDateKey(m.date);
              if (!chunk.includes(date)) continue;
              out.push({
                campaignId: String(c.campaign_id),
                campaignName: c.ad_name,
                date,
                impressions: m.impression ?? 0,
                clicks: m.clicks ?? 0,
                expense: Math.round(m.expense ?? 0),
                gmv: Math.round(m.broad_gmv ?? 0),
                orders: m.broad_order ?? 0,
                dailyBudget: null,
              });
            }
          }
        }
      }
    }
    return out;
  }
}
