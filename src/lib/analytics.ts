import type { AdDailyPerformance, Order } from "./shopee/types";
import { change, isCancelled, isReturned, type DashboardMetrics } from "./metrics";
import { dec, money, pct, roas } from "./format";
import { vnDateKey, vnHour } from "./time";

/** Số đơn theo thứ (T2…CN) × giờ (0–23), giờ Việt Nam. */
export function orderHeatmap(orders: Order[]): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const o of orders) {
    const dow = new Date(`${vnDateKey(o.createdAt)}T00:00:00Z`).getUTCDay(); // 0 = CN
    grid[(dow + 6) % 7][vnHour(o.createdAt)] += 1;
  }
  return grid;
}

/** Tổng số đơn theo giờ. */
export function ordersByHour(orders: Order[]): number[] {
  const h = new Array<number>(24).fill(0);
  for (const o of orders) h[vnHour(o.createdAt)] += 1;
  return h;
}

export interface ProductRow {
  name: string;
  quantity: number;
  revenue: number;
  share: number;
}

/** Sản phẩm xếp theo doanh thu thuần (bỏ đơn huỷ, hoàn). */
export function productTable(orders: Order[]): ProductRow[] {
  const map = new Map<string, ProductRow>();
  for (const o of orders) {
    if (isCancelled(o) || isReturned(o)) continue;
    for (const it of o.items) {
      const r = map.get(it.name) ?? { name: it.name, quantity: 0, revenue: 0, share: 0 };
      r.quantity += it.quantity;
      r.revenue += it.price * it.quantity;
      map.set(it.name, r);
    }
  }
  const rows = [...map.values()].sort((a, b) => b.revenue - a.revenue);
  const total = rows.reduce((s, r) => s + r.revenue, 0);
  return rows.map((r) => ({ ...r, share: total ? r.revenue / total : 0 }));
}

/** Bao nhiêu sản phẩm đầu bảng tạo ra 80% doanh thu. */
export function paretoCount(rows: ProductRow[]): number {
  let acc = 0;
  for (let i = 0; i < rows.length; i++) {
    acc += rows[i].share;
    if (acc >= 0.8) return i + 1;
  }
  return rows.length;
}

export function cancelReasons(orders: Order[]): { reason: string; count: number; amount: number }[] {
  const map = new Map<string, { reason: string; count: number; amount: number }>();
  for (const o of orders.filter(isCancelled)) {
    const k = o.cancelReason ?? "Không rõ";
    const r = map.get(k) ?? { reason: k, count: 0, amount: 0 };
    r.count += 1;
    r.amount += o.totalAmount;
    map.set(k, r);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export interface Suggestion {
  tone: "ok" | "warn" | "bad";
  title: string;
  body: string;
}

const hourRange = (h: number) => `${h}h–${h + 1}h`;

/**
 * "Việc nên làm": luật đơn giản rút ra từ số liệu trong kỳ.
 * Mỗi việc gồm phát hiện + con số + hành động.
 */
export function suggestions(m: DashboardMetrics, p: DashboardMetrics, orders: Order[], ads: AdDailyPerformance[]): Suggestion[] {
  const out: Suggestion[] = [];

  const roasChange = change(m.roasGmv, p.roasGmv);
  if (roasChange != null && roasChange <= -0.1) {
    out.push({
      tone: "bad",
      title: `ROAS giảm ${pct(-roasChange, 0)} so với kỳ trước`,
      body: `ROAS ${roas(m.roasGmv)} so với ${roas(p.roasGmv)}. Xem lại chiến dịch tiêu nhiều mà ROAS thấp trước khi tăng ngân sách.`,
    });
  } else if (roasChange != null && roasChange >= 0.1) {
    out.push({
      tone: "ok",
      title: `ROAS tăng ${pct(roasChange, 0)} so với kỳ trước`,
      body: `ROAS ${roas(m.roasGmv)} so với ${roas(p.roasGmv)}. Có thể tăng dần ngân sách cho chiến dịch đang đạt mục tiêu.`,
    });
  }

  const weak = new Map<string, { name: string; expense: number; gmv: number }>();
  for (const a of ads) {
    const r = weak.get(a.campaignId) ?? { name: a.campaignName, expense: 0, gmv: 0 };
    r.expense += a.expense;
    r.gmv += a.gmv;
    weak.set(a.campaignId, r);
  }
  const worst = [...weak.values()].filter((c) => c.expense > 0).sort((a, b) => a.gmv / a.expense - b.gmv / b.expense)[0];
  if (worst && m.roasGmv && worst.gmv / worst.expense < m.roasGmv * 0.8) {
    out.push({
      tone: "warn",
      title: `Chiến dịch kém nhất: ${worst.name}`,
      body: `ROAS ${dec(worst.gmv / worst.expense, 2)}, thấp hơn mức chung ${roas(m.roasGmv)}. Đã tiêu ${money(worst.expense)}. Nâng ROAS mục tiêu hoặc giảm ngân sách chiến dịch này.`,
    });
  }

  const cancelRate = m.grossSales ? m.cancelledAmount / m.grossSales : 0;
  if (cancelRate >= 0.08) {
    const top = cancelReasons(orders)[0];
    out.push({
      tone: "warn",
      title: `Đơn huỷ chiếm ${pct(cancelRate, 0)} doanh số`,
      body: top ? `Lý do nhiều nhất: ${top.reason.toLowerCase()} (${top.count} đơn). Kiểm tra tồn kho và thời gian chuẩn bị hàng.` : "Kiểm tra tồn kho và thời gian chuẩn bị hàng.",
    });
  }

  const byHour = ordersByHour(orders.filter((o) => !isCancelled(o)));
  const best = byHour
    .map((n, h) => ({ n, h }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .filter((x) => x.n > 0)
    .sort((a, b) => a.h - b.h);
  if (best.length) {
    out.push({
      tone: "ok",
      title: `Giờ vàng: ${best.map((b) => hourRange(b.h)).join(", ")}`,
      body: `Khung giờ ra nhiều đơn nhất trong kỳ. Đảm bảo ngân sách quảng cáo còn tiền trước các giờ này mỗi ngày.`,
    });
  }

  const products = productTable(orders);
  if (products[0] && products[0].share >= 0.35) {
    out.push({
      tone: "warn",
      title: `Phụ thuộc vào một sản phẩm`,
      body: `${products[0].name} tạo ${pct(products[0].share, 0)} doanh thu. Đẩy thêm sản phẩm thứ hai để giảm rủi ro khi sản phẩm này hết hàng hoặc bị đối thủ ép giá.`,
    });
  }

  return out;
}

/* ---------- Bán hàng ---------- */

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const kept = (o: Order) => !isCancelled(o) && !isReturned(o);

export function byWeekday(orders: Order[], ads: AdDailyPerformance[]) {
  const rows = WEEKDAYS.map((d) => ({ day: d, days: new Set<string>(), revenue: 0, orders: 0, spend: 0, adGmv: 0 }));
  const idx = (dateKey: string) => (new Date(`${dateKey}T00:00:00Z`).getUTCDay() + 6) % 7;
  for (const o of orders) {
    const k = vnDateKey(o.createdAt);
    const r = rows[idx(k)];
    r.days.add(k);
    if (kept(o)) {
      r.revenue += o.totalAmount;
      r.orders += 1;
    }
  }
  for (const a of ads) {
    const r = rows[idx(a.date)];
    r.days.add(a.date);
    r.spend += a.expense;
    r.adGmv += a.gmv;
  }
  return rows.map((r) => ({
    day: r.day,
    revenuePerDay: r.days.size ? r.revenue / r.days.size : 0,
    ordersPerDay: r.days.size ? r.orders / r.days.size : 0,
    roas: r.spend ? r.adGmv / r.spend : null,
  }));
}

export function byChannel(orders: Order[]) {
  const map = new Map<string, { channel: string; revenue: number; orders: number }>();
  for (const o of orders.filter(kept)) {
    const k = o.channel ?? "Khác";
    const r = map.get(k) ?? { channel: k, revenue: 0, orders: 0 };
    r.revenue += o.totalAmount;
    r.orders += 1;
    map.set(k, r);
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}

/* ---------- Khách hàng ---------- */

export function byProvince(orders: Order[]) {
  const map = new Map<string, { province: string; orders: number; kept: number; revenue: number }>();
  for (const o of orders) {
    const k = o.province ?? "Không rõ";
    const r = map.get(k) ?? { province: k, orders: 0, kept: 0, revenue: 0 };
    r.orders += 1;
    if (kept(o)) {
      r.kept += 1;
      r.revenue += o.totalAmount;
    }
    map.set(k, r);
  }
  return [...map.values()].sort((a, b) => b.orders - a.orders).map((r) => ({ ...r, keepRate: r.orders ? r.kept / r.orders : 0 }));
}

/** Phân bố giá trị đơn theo khoảng và gợi ý ngưỡng mã giảm giá. */
export function orderValueBuckets(orders: Order[]) {
  const edges = [0, 300_000, 500_000, 1_000_000, 1_500_000, 2_000_000, Infinity];
  const labels = ["Dưới 300k", "300k–500k", "500k–1tr", "1tr–1,5tr", "1,5tr–2tr", "Từ 2tr"];
  const vals = orders.filter(kept).map((o) => o.totalAmount).sort((a, b) => a - b);
  const buckets = labels.map((label, i) => ({ label, count: vals.filter((v) => v >= edges[i] && v < edges[i + 1]).length }));
  const median = vals.length ? vals[Math.floor(vals.length / 2)] : 0;
  // Ngưỡng mã giảm giá: cao hơn giá trị đơn giữa khoảng 20%, làm tròn 50k, để khách mua thêm một món.
  const threshold = Math.ceil((median * 1.2) / 50_000) * 50_000;
  return { buckets, median, threshold };
}

/** Tỷ lệ khách mua từ 2 đơn trở lên trong kỳ. */
export function repeatRate(orders: Order[]) {
  const counts = new Map<string, number>();
  for (const o of orders.filter(kept)) if (o.buyerId) counts.set(o.buyerId, (counts.get(o.buyerId) ?? 0) + 1);
  const buyers = counts.size;
  const repeat = [...counts.values()].filter((n) => n > 1).length;
  return { buyers, repeat, rate: buyers ? repeat / buyers : 0 };
}

/* ---------- Quảng cáo theo giờ ---------- */

/**
 * ROAS ước tính theo giờ: chi phí QC chia theo giờ tỷ lệ với lượt nhấp (giả định phân bố đều trong ngày có điều chỉnh đêm),
 * doanh số = đơn kênh Quảng cáo trong giờ đó. Shopee không trả số theo giờ cho mọi chiến dịch, nên đây là ước tính.
 */
export function adHourMap(orders: Order[], ads: AdDailyPerformance[]) {
  const spendWeight = [0.4, 0.3, 0.2, 0.2, 0.2, 0.3, 0.6, 0.9, 1.1, 1.2, 1.3, 1.3, 1.2, 1.1, 1.1, 1.1, 1.1, 1.1, 1.2, 1.3, 1.4, 1.4, 1.2, 0.8];
  const totalW = spendWeight.reduce((a, b) => a + b, 0);
  const spend = ads.reduce((s, a) => s + a.expense, 0);
  const rev = new Array<number>(24).fill(0);
  for (const o of orders) if (kept(o) && o.channel === "Quảng cáo") rev[vnHour(o.createdAt)] += o.totalAmount;
  const totalRev = rev.reduce((a, b) => a + b, 0);
  // Quy đổi để tổng doanh số khớp GMV quảng cáo Shopee báo.
  const adGmv = ads.reduce((s, a) => s + a.gmv, 0);
  const scale = totalRev ? adGmv / totalRev : 0;
  return spendWeight.map((w, h) => {
    const s = (spend * w) / totalW;
    const r = rev[h] * scale;
    return { hour: h, spend: s, roas: s ? r / s : 0 };
  });
}

/* ---------- Lãi lỗ ---------- */

export interface ProfitInput {
  netRevenue: number;
  adSpend: number;
  products: { name: string; quantity: number; revenue: number }[];
  months: { month: string; netRevenue: number; adSpend: number; units: Record<string, number> }[];
}

export function profitInput(orders: Order[], ads: AdDailyPerformance[]): ProfitInput {
  const months = new Map<string, ProfitInput["months"][number]>();
  const m = (k: string) => {
    const key = k.slice(0, 7);
    if (!months.has(key)) months.set(key, { month: key, netRevenue: 0, adSpend: 0, units: {} });
    return months.get(key)!;
  };
  for (const o of orders.filter(kept)) {
    const r = m(vnDateKey(o.createdAt));
    r.netRevenue += o.totalAmount;
    for (const it of o.items) r.units[it.name] = (r.units[it.name] ?? 0) + it.quantity;
  }
  for (const a of ads) m(a.date).adSpend += a.expense;
  const list = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  return {
    netRevenue: list.reduce((s, x) => s + x.netRevenue, 0),
    adSpend: list.reduce((s, x) => s + x.adSpend, 0),
    products: productTable(orders).map((p) => ({ name: p.name, quantity: p.quantity, revenue: p.revenue })),
    months: list,
  };
}

/** Các mức phí giả định cho tới khi có số quyết toán thật từ Shopee. */
export const FEE_ASSUMPTIONS = {
  fixed: 0.09, // phí cố định
  payment: 0.05, // phí thanh toán
  service: 0.06, // phí dịch vụ (Freeship Xtra, Voucher Xtra)
  tax: 0.015, // thuế Shopee khấu trừ hộ kinh doanh (1% GTGT + 0,5% TNCN)
  adVat: 0.08, // VAT trên hoá đơn quảng cáo
};

export function profitBreakdown(input: { netRevenue: number; adSpend: number; cogs: number }, opts: { adVat: boolean; household: boolean }) {
  const f = FEE_ASSUMPTIONS;
  const shopeeFees = input.netRevenue * (f.fixed + f.payment + f.service);
  const marketing = input.adSpend * (opts.adVat ? 1 + f.adVat : 1);
  const tax = opts.household ? input.netRevenue * f.tax : 0;
  const profit = input.netRevenue - shopeeFees - marketing - tax - input.cogs;
  const marginBeforeAds = input.netRevenue - shopeeFees - tax - input.cogs;
  return {
    shopeeFees,
    marketing,
    tax,
    cogs: input.cogs,
    profit,
    margin: input.netRevenue ? profit / input.netRevenue : 0,
    breakEvenRoas: marginBeforeAds > 0 ? (input.netRevenue / marginBeforeAds) * (opts.adVat ? 1 + f.adVat : 1) : null,
  };
}

export { WEEKDAYS };
