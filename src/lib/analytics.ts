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
