import type { AdDailyPerformance, Order, OrderItem, OrderStatus } from "../src/lib/shopee/types";
import { vnDateKey } from "../src/lib/time";

/**
 * Đọc các phản hồi mà trang Kênh Người Bán tự gọi (do discover.ts bắt được) và đổi sang kiểu dữ liệu chung của WellNex.
 * Shopee không công bố cấu trúc này, nên mọi chỗ đoán đều nằm ở đây và có thể kiểm tra bằng `npm run robot:thu`
 * (chỉ in số lượng và tổng, không in tên khách, địa chỉ).
 */
type Json = Record<string, unknown>;
export interface Resp {
  path: string;
  body: unknown;
  /** Nội dung gửi lên (JSON chuỗi) nếu có, dùng để biết khung ngày của số liệu. */
  req?: string;
}

const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : v === undefined || v === null || typeof v === "object" ? undefined : String(v));
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

/**
 * Shopee ghi tiền trong API trang người bán nhân 100.000 (ví dụ 12.900.000.000 = 129.000đ).
 * Chưa xác minh với số thật: `npm run robot:thu` in cả số gốc để so với con số anh thấy trên Kênh Người Bán.
 */
export const MONEY_SCALE = 100_000;
export const toDong = (raw: number): number => Math.round(raw / MONEY_SCALE);

/** Đổi mốc thời gian (giây hoặc mili giây) sang Date. */
export function toDate(v: unknown): Date | undefined {
  const n = num(v);
  if (n === undefined || n <= 0) return undefined;
  return new Date(n < 1e11 ? n * 1000 : n);
}

/** Tìm trường thời gian tạo đơn: thử vài tên hay gặp ở mọi tầng của thẻ đơn. */
const CREATE_KEYS = ["create_time", "order_create_time", "created_time", "create_timestamp", "order_time"];
function findCreateTime(card: unknown, depth = 0): Date | undefined {
  const o = obj(card);
  if (!o || depth > 6) return undefined;
  for (const k of CREATE_KEYS) {
    const d = toDate(o[k]);
    if (d) return d;
  }
  for (const v of Object.values(o)) {
    const d = Array.isArray(v) ? v.map((x) => findCreateTime(x, depth + 1)).find(Boolean) : findCreateTime(v, depth + 1);
    if (d) return d;
  }
  return undefined;
}

/**
 * Danh sách đơn của Shopee không có giờ tạo đơn. Mã đơn Shopee bắt đầu bằng ngày tạo dạng YYMMDD (ví dụ 261208…),
 * nên lấy ngày từ đó và đặt giờ 12:00 (giờ Việt Nam). Chỉ đúng theo NGÀY, biểu đồ theo giờ sẽ chưa chính xác.
 */
export function dateFromOrderSn(sn: string): Date | undefined {
  const m = /^(\d{2})(\d{2})(\d{2})/.exec(sn);
  if (!m) return undefined;
  const [y, mo, d] = [2000 + Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  const date = new Date(Date.UTC(y, mo - 1, d, 5)); // 12:00 giờ Việt Nam = 05:00 UTC
  return date.getUTCMonth() === mo - 1 ? date : undefined;
}

/** Đổi trạng thái chữ/số của Shopee sang trạng thái chung. Giá trị lạ trả về null để in ra kiểm tra. */
export function mapStatus(raw: unknown): OrderStatus | null {
  const s = String(raw ?? "").toLowerCase();
  if (!s) return null;
  const rules: [RegExp, OrderStatus][] = [
    [/unpaid|chưa thanh toán/, "UNPAID"],
    [/to_return|return|refund|trả hàng|hoàn/, "TO_RETURN"],
    [/in_cancel|cancel_request/, "IN_CANCEL"],
    [/cancel|huỷ|hủy/, "CANCELLED"],
    [/đvvc|giao cho đơn vị|giao cho dvvc/, "SHIPPED"], // "Đã giao cho ĐVVC" = đang trên đường, chưa hoàn thành
    [/complete|hoàn thành|delivered|đã giao|nhận được hàng|đã nhận/, "COMPLETED"],
    [/to_confirm|confirm_receive/, "TO_CONFIRM_RECEIVE"],
    [/ship|shipping|đang giao|vận chuyển/, "SHIPPED"],
    [/process|đã xử lý/, "PROCESSED"],
    [/ready|to_ship|pending|chờ lấy hàng|chờ xử lý/, "READY_TO_SHIP"],
  ];
  return rules.find(([re]) => re.test(s))?.[1] ?? null;
}

export interface ParsedOrders {
  orders: Order[];
  /** Tổng tiền gốc (chưa chia) để kiểm tra hệ số tiền. */
  rawTotalSum: number;
  /** Các giá trị trạng thái gốc chưa nhận ra. */
  unknownStatuses: string[];
  /** Số thẻ đơn không có thời gian tạo (dùng giờ hiện tại thay thế). */
  withoutTime: number;
  /** Đường dẫn trang chi tiết của từng đơn (mã đơn → /portal/sale/order/…), nếu thẻ đơn có. */
  detailPaths: Map<string, string>;
}

export function parseOrders(responses: Resp[], now = new Date()): ParsedOrders {
  const seen = new Map<string, Order>();
  let rawTotalSum = 0;
  let withoutTime = 0;
  const unknown = new Set<string>();
  const detailPaths = new Map<string, string>();

  for (const r of responses) {
    if (!r.path.endsWith("/get_order_list_card_list")) continue;
    for (const c of arr(obj(obj(r.body)?.data)?.card_list)) {
      const card = obj(c);
      const oc = obj(card?.order_card) ?? obj(card?.package_level_order_card);
      if (!oc) continue;
      const sn = str(obj(oc.card_header)?.order_sn);
      if (!sn || seen.has(sn)) continue;
      const odp = str(obj(oc.order_ext_info)?.odp_url_path_query) ?? str(obj(card?.order_ext_info)?.odp_url_path_query);
      if (odp?.startsWith("/portal/sale/order/")) detailPaths.set(sn, odp.split("?")[0]);

      // Đơn nhiều kiện: thông tin nằm trong package_list.
      const pkgs = arr(oc.package_list).map(obj).filter((x): x is Json => !!x);
      const base = pkgs[0] ?? oc;
      const total = num(obj(oc.payment_info)?.total_price) ?? num(obj(base.payment_info)?.total_price) ?? 0;
      rawTotalSum += total;

      const groups = [oc, ...pkgs].flatMap((p) => arr(obj(p.item_info_group)?.item_info_list));
      const itemsRaw = groups.flatMap((g) => arr(obj(g)?.item_list)).map(obj).filter((x): x is Json => !!x);
      const qty = itemsRaw.reduce((a, i) => a + (num(i.amount) ?? 1), 0) || 1;
      const items: OrderItem[] = itemsRaw.map((i) => ({
        name: str(i.name) ?? "Sản phẩm",
        quantity: num(i.amount) ?? 1,
        // API danh sách không có giá từng món: chia đều theo số lượng (chỉ là ước lượng).
        price: Math.round(toDong(total) / qty),
      }));

      const statusRaw = obj(oc.status_info)?.status ?? obj(base.status_info)?.status;
      const status = mapStatus(statusRaw);
      if (status === null) unknown.add(String(statusRaw));

      let createdAt = findCreateTime(card) ?? dateFromOrderSn(sn);
      if (!createdAt) withoutTime++;
      // Giờ tạm 12:00 của đơn hôm nay có thể rơi vào tương lai và bị bỏ khi ghi: kéo về hiện tại.
      if (createdAt && createdAt > now) createdAt = now;

      seen.set(sn, {
        orderSn: sn,
        createdAt: createdAt ?? now,
        status: status ?? "READY_TO_SHIP",
        totalAmount: toDong(total),
        returned: status === "TO_RETURN",
        items,
        buyerId: str(obj(oc.card_header)?.buyer_info && obj(obj(oc.card_header)!.buyer_info)?.user_id),
        cancelReason: undefined,
      });
    }
  }
  return { orders: [...seen.values()], rawTotalSum, unknownStatuses: [...unknown], withoutTime, detailPaths };
}

export interface ParsedAds {
  ads: AdDailyPerformance[];
  rawCostSum: number;
  /** Mẫu khoá thời gian gốc đầu tiên, để biết định dạng. */
  sampleKey: string | null;
}

/** Quảng cáo toàn shop theo ngày, từ /api/pas/v1/report/get_time_graph/. Chiến dịch chi tiết sẽ làm sau. */
export function parseAds(responses: Resp[]): ParsedAds {
  const byDate = new Map<string, AdDailyPerformance>();
  let rawCostSum = 0;
  let sampleKey: string | null = null;
  // Cùng một mốc thời gian có thể được trang tải nhiều lần: giữ bản mới nhất để không cộng đôi.
  const rows = new Map<string, Json>();
  for (const r of responses) {
    if (!r.path.includes("/report/get_time_graph")) continue;
    for (const row of arr(obj(obj(r.body)?.data)?.report_by_time)) {
      const o = obj(row);
      if (o && obj(o.metrics)) rows.set(String(o.key), o);
    }
  }
  {
    for (const o of rows.values()) {
      const m = obj(o.metrics)!;
      sampleKey ??= String(o.key);
      const d = toDate(o.key);
      const date = d ? vnDateKey(d) : /^\d{4}-\d{2}-\d{2}/.test(String(o.key)) ? String(o.key).slice(0, 10) : null;
      if (!date) continue;
      const cost = num(m.cost) ?? 0;
      rawCostSum += cost;
      const cur = byDate.get(date) ?? {
        campaignId: "shop",
        campaignName: "Quảng cáo toàn shop",
        date,
        impressions: 0,
        clicks: 0,
        expense: 0,
        gmv: 0,
        orders: 0,
        dailyBudget: null,
      };
      cur.impressions += num(m.impression) ?? 0;
      cur.clicks += num(m.click) ?? 0;
      cur.expense += toDong(cost);
      cur.gmv += toDong(num(m.broad_gmv) ?? num(m.direct_gmv) ?? 0);
      cur.orders += num(m.broad_order) ?? num(m.direct_order) ?? 0;
      byDate.set(date, cur);
    }
  }
  return { ads: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), rawCostSum, sampleKey };
}

export interface OrderDetail {
  createdAt?: Date;
  cancelReason?: string;
  items: OrderItem[];
  /** Tổng tiền gốc (chuỗi Shopee) để so với tổng các món. */
  totalRaw?: number;
}

/** Đọc /api/v3/order/get_one_order (trang chi tiết đơn): giờ đặt thật, lý do huỷ, giá từng món. */
export function parseOrderDetail(body: unknown): OrderDetail | null {
  const d = obj(obj(body)?.data);
  if (!d || !str(d.order_sn)) return null;
  const items: OrderItem[] = arr(d.order_items)
    .map(obj)
    .filter((x): x is Json => !!x)
    .map((i) => ({
      name: str(obj(i.product)?.name) ?? str(obj(i.item_model)?.name) ?? "Sản phẩm",
      quantity: num(i.amount) ?? 1,
      price: toDong(num(i.order_price) ?? 0),
    }));
  const reason = str(d.cancel_reason_ext) ?? str(d.buyer_cancel_reason);
  return { createdAt: toDate(d.create_time), cancelReason: reason && reason !== "0" ? reason : undefined, items, totalRaw: num(d.total_price) };
}

/** Quảng cáo theo từng chiến dịch cho từng ngày, từ /api/pas/v1/report/get/ (chỉ nhận khung đúng 1 ngày). */
export function parseCampaignAds(responses: Resp[]): AdDailyPerformance[] {
  const names = new Map<string, string>();
  for (const r of responses) {
    const c = obj(obj(obj(r.body)?.data)?.campaign);
    const id = str(c?.campaign_id);
    const name = str(c?.name);
    if (id && name) names.set(id, name);
  }
  const byKey = new Map<string, AdDailyPerformance>();
  for (const r of responses) {
    if (!r.path.includes("/pas/v1/report/get/") || !r.req) continue;
    let q: Json | null = null;
    try {
      q = obj(JSON.parse(r.req));
    } catch {
      continue;
    }
    const from = toDate(q?.start_time);
    const to = toDate(q?.end_time);
    if (!from || !to || to.getTime() - from.getTime() > 86_400_000) continue;
    const date = vnDateKey(from);
    for (const row of arr(obj(r.body)?.data)) {
      const o = obj(row);
      const m = obj(o?.metrics);
      const id = str(o?.key);
      if (!o || !m || !id) continue;
      byKey.set(`${id}|${date}`, {
        campaignId: id,
        campaignName: names.get(id) ?? `Chiến dịch ${id}`,
        date,
        impressions: num(m.impression) ?? 0,
        clicks: num(m.click) ?? 0,
        expense: toDong(num(m.cost) ?? 0),
        gmv: toDong(num(m.broad_gmv) ?? num(m.direct_gmv) ?? 0),
        orders: num(m.broad_order) ?? num(m.direct_order) ?? 0,
        dailyBudget: null,
      });
    }
  }
  return [...byKey.values()];
}
