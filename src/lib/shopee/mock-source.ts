import type { AdDailyPerformance, Order, OrderStatus, ReturnRequest, ShopDataSource, ShopInfo, TimeRange } from "./types";
import { MOCK_RETURNS } from "../mock/returns";
import { eachDay, vnDateKey, vnStartOfDay } from "../time";

/**
 * Dữ liệu mẫu dùng trong lúc chưa có Partner ID/Key của Shopee.
 *
 * Số được sinh theo ngày bằng một bộ số ngẫu nhiên có hạt giống cố định,
 * nên cùng một ngày luôn ra cùng một con số (tải lại trang không bị nhảy số).
 * Ngày hôm nay chỉ có các đơn tới thời điểm hiện tại.
 */

export const PRODUCTS = [
  { name: "Bộ chăn ga gối Tencel lụa 4 món Landtex", price: 1_240_000 },
  { name: "Ruột gối cao su non Landtex", price: 528_000 },
  { name: "Ga chun chống thấm cotton Landtex", price: 539_000 },
  { name: "Chăn lông vũ nhân tạo 4 mùa Landtex", price: 1_550_000 },
];

export const CAMPAIGNS = [
  { id: "c-1001", name: "Ruột gối cao su non – Tăng tốc", budget: 422_000, roas: 11 },
  { id: "c-1002", name: "Tự động chọn sản phẩm (cấp shop)", budget: 500_000, roas: 5.5 },
  { id: "c-1003", name: "Bộ chăn ga gối Tencel – Tìm kiếm", budget: 300_000, roas: 7.5 },
];

const CANCEL_REASONS = [
  "Hết hàng",
  "Hết hàng",
  "Hết hàng",
  "Người bán không gửi đúng hạn",
  "Chưa được thanh toán",
  "Đổi ý, không muốn mua",
  "Lý do khác",
];

const PROVINCES: [string, number][] = [
  ["TP. Hồ Chí Minh", 30], ["Hà Nội", 26], ["Đà Nẵng", 6], ["Bình Dương", 6], ["Đồng Nai", 5],
  ["Hải Phòng", 5], ["Cần Thơ", 4], ["Khánh Hoà", 3], ["Nghệ An", 3], ["Tỉnh khác", 12],
];
const CHANNELS: [NonNullable<Order["channel"]>, number][] = [
  ["Quảng cáo", 45], ["Thẻ sản phẩm", 30], ["Tiếp thị liên kết", 15], ["Video", 6], ["Live", 4],
];

function pickWeighted<T>(list: [T, number][], r: number): T {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let x = r * total;
  for (const [v, w] of list) if ((x -= w) <= 0) return v;
  return list[list.length - 1][0];
}

/** Trọng số đơn theo giờ: đông 9h–11h và 20h–22h, vắng ban đêm. */
const HOUR_WEIGHT = [1, 0.5, 0.3, 0.2, 0.2, 0.4, 1, 2, 3, 5, 5, 4.5, 3.5, 3, 3, 3, 3, 3.2, 3.5, 4, 5, 5, 4, 2];

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Bộ sinh số ngẫu nhiên mulberry32: cùng hạt giống → cùng dãy số. */
function rng(seed: string) {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickHour(r: number): number {
  const total = HOUR_WEIGHT.reduce((a, b) => a + b, 0);
  let x = r * total;
  for (let h = 0; h < 24; h++) {
    x -= HOUR_WEIGHT[h];
    if (x <= 0) return h;
  }
  return 23;
}

function ordersForDay(dateKey: string): Order[] {
  const rand = rng(`orders:${dateKey}`);
  const weekday = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  const base = weekday === 0 || weekday === 6 ? 6 : 4;
  const count = base + Math.floor(rand() * 5);
  const start = vnStartOfDay(dateKey).getTime();
  const orders: Order[] = [];
  for (let i = 0; i < count; i++) {
    const p = PRODUCTS[Math.floor(rand() * PRODUCTS.length)];
    const qty = rand() < 0.15 ? 2 : 1;
    const minute = pickHour(rand()) * 60 + Math.floor(rand() * 60);
    const roll = rand();
    let status: OrderStatus = "COMPLETED";
    let returned = false;
    let cancelReason: string | undefined;
    if (roll < 0.12) {
      status = "CANCELLED";
      cancelReason = CANCEL_REASONS[Math.floor(rand() * CANCEL_REASONS.length)];
    }
    else if (roll < 0.16) {
      status = "COMPLETED";
      returned = true;
    } else if (roll < 0.4) status = "SHIPPED";
    orders.push({
      orderSn: `${dateKey.slice(2).replaceAll("-", "")}MOCK${String(i).padStart(3, "0")}`,
      createdAt: new Date(start + minute * 60_000),
      status,
      totalAmount: p.price * qty,
      returned,
      items: [{ name: p.name, quantity: qty, price: p.price }],
      cancelReason,
      province: pickWeighted(PROVINCES, rand()),
      buyerId: `b${Math.floor(rand() * (rand() < 0.25 ? 40 : 4000))}`,
      channel: pickWeighted(CHANNELS, rand()),
    });
  }
  return orders;
}

function adsForDay(dateKey: string, dayFraction: number): AdDailyPerformance[] {
  const rand = rng(`ads:${dateKey}`);
  return CAMPAIGNS.map((c) => {
    const spendShare = 0.55 + rand() * 0.45;
    const expense = Math.round(c.budget * spendShare * dayFraction);
    const roas = c.roas * (0.6 + rand() * 0.8);
    const clicks = Math.round(expense / (1_800 + rand() * 1_200));
    return {
      campaignId: c.id,
      campaignName: c.name,
      date: dateKey,
      impressions: clicks * Math.round(25 + rand() * 15),
      clicks,
      expense,
      gmv: Math.round(expense * roas),
      orders: Math.round((expense * roas) / 700_000),
      dailyBudget: c.budget,
    };
  });
}

export class MockShopDataSource implements ShopDataSource {
  constructor(private readonly now: () => Date = () => new Date()) {}

  async getShopInfo(): Promise<ShopInfo> {
    return { shopId: "mock-landtex", name: "Landtex", source: "mock" };
  }

  async getOrders(range: TimeRange): Promise<Order[]> {
    const now = this.now();
    const to = range.to < now ? range.to : now;
    return this.days(range, to)
      .flatMap(ordersForDay)
      .filter((o) => o.createdAt >= range.from && o.createdAt < to);
  }

  async getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]> {
    const now = this.now();
    const to = range.to < now ? range.to : now;
    const todayKey = vnDateKey(now);
    return this.days(range, to).flatMap((d) => {
      // Hôm nay mới tiêu được một phần ngân sách, tính theo giờ đã trôi qua.
      const frac = d === todayKey ? (now.getTime() - vnStartOfDay(d).getTime()) / 86_400_000 : 1;
      return adsForDay(d, frac);
    });
  }

  /** Hàng hoàn mẫu: lấy từ danh sách kiện mẫu, tính lùi từ thời điểm hiện tại. */
  async getReturns(range: TimeRange): Promise<ReturnRequest[]> {
    const now = this.now();
    const status = { "dang-ve": "ACCEPTED", "cho-kiem": "PROCESSING", "da-nhan": "CLOSED", "co-van-de": "SELLER_DISPUTE" } as const;
    return MOCK_RETURNS.map((r): ReturnRequest => ({
      returnSn: `RT-${r.orderSn}`,
      orderSn: r.orderSn,
      createdAt: new Date(now.getTime() - r.sentDaysAgo * 86_400_000),
      status: status[r.status],
      refundAmount: r.value,
      reason: r.reason,
      productName: r.product,
    })).filter((r) => r.createdAt >= range.from && r.createdAt < range.to);
  }

  private days(range: TimeRange, to: Date): string[] {
    if (to <= range.from) return [];
    return eachDay(vnDateKey(range.from), vnDateKey(new Date(to.getTime() - 1)));
  }
}
