/**
 * Mục tiêu tháng và luật quảng cáo tự động theo lãi.
 *
 * Chủ shop tự nhập mục tiêu tháng (doanh thu thuần, % chi phí QC tối đa, % lãi muốn giữ)
 * và giá vốn từng sản phẩm. Từ đó tính:
 * - Lãi trước quảng cáo = giá bán − phí Shopee và thuế − giá vốn.
 * - ROAS hoà vốn = (1 + VAT quảng cáo) / tỷ lệ lãi trước quảng cáo. Dưới mức này là bán lỗ.
 * - ROAS giữ lãi = (1 + VAT quảng cáo) / (tỷ lệ lãi trước QC − % lãi muốn giữ),
 *   và không thấp hơn mức trần chi phí QC của tháng.
 */
import { FEE_ASSUMPTIONS } from "./analytics";

export type Mode = "giu-lai" | "tang-truong" | "xa-hang";

export const MODES: { id: Mode; label: string; when: string; floor: string }[] = [
  { id: "giu-lai", label: "Giữ lãi", when: "Tháng bình thường", floor: "ROAS giữ lãi" },
  { id: "tang-truong", label: "Tăng trưởng", when: "Doanh thu chậm hơn mục tiêu, sản phẩm mới cần đơn", floor: "ROAS hoà vốn + 20%" },
  { id: "xa-hang", label: "Xả hàng", when: "Hàng tồn, hết trend", floor: "ROAS hoà vốn" },
];

export interface MonthGoal {
  /** YYYY-MM */
  month: string;
  netRevenue: number;
  /** 0–1 */
  maxAdCost: number;
  /** 0–1 */
  keepProfit: number;
}

/** Phí Shopee + thuế tính trên giá bán (giả định tới khi có số quyết toán). */
export const FEE_RATE = FEE_ASSUMPTIONS.fixed + FEE_ASSUMPTIONS.payment + FEE_ASSUMPTIONS.service + FEE_ASSUMPTIONS.tax;
const AD = 1 + FEE_ASSUMPTIONS.adVat;

export interface ProductRoas {
  /** Lãi trước quảng cáo (đồng / sản phẩm). */
  marginBeforeAds: number;
  /** Tỷ lệ lãi trước quảng cáo trên giá bán, 0–1. */
  marginRate: number;
  /** null khi giá bán không đủ bù giá vốn + phí: quảng cáo kiểu gì cũng lỗ. */
  breakEven: number | null;
  /** null khi không thể giữ được % lãi mong muốn với giá này. */
  keepProfit: number | null;
}

export function productRoas(price: number, cost: number, goal: Pick<MonthGoal, "maxAdCost" | "keepProfit">): ProductRoas {
  const marginBeforeAds = Math.round(price * (1 - FEE_RATE) - cost);
  const marginRate = price > 0 ? marginBeforeAds / price : 0;
  const breakEven = marginRate > 0 ? AD / marginRate : null;
  const room = marginRate - goal.keepProfit;
  const fromProfit = room > 0 ? AD / room : null;
  const fromCap = goal.maxAdCost > 0 ? AD / goal.maxAdCost : null;
  const keepProfit = fromProfit === null ? null : Math.max(fromProfit, fromCap ?? 0);
  return { marginBeforeAds, marginRate, breakEven, keepProfit };
}

/** ROAS sàn hệ thống được hạ tới, theo chế độ của sản phẩm. */
export function floorRoas(r: ProductRoas, mode: Mode): number | null {
  if (r.breakEven === null) return null;
  if (mode === "xa-hang") return r.breakEven;
  if (mode === "tang-truong") return r.breakEven * 1.2;
  return r.keepProfit;
}

/** Tiến độ tháng: so doanh thu và chi phí QC đã đạt với mục tiêu, theo số ngày đã qua. */
export function monthPace(goal: MonthGoal, done: { netRevenue: number; adSpend: number }, dayOfMonth: number, daysInMonth: number) {
  const expected = goal.netRevenue * (dayOfMonth / daysInMonth);
  const adBudget = goal.netRevenue * goal.maxAdCost;
  return {
    adBudget,
    revenuePct: goal.netRevenue > 0 ? done.netRevenue / goal.netRevenue : 0,
    /** >1 là đang vượt nhịp. */
    revenuePace: expected > 0 ? done.netRevenue / expected : 0,
    adCostRatio: done.netRevenue > 0 ? done.adSpend / done.netRevenue : null,
    projected: dayOfMonth > 0 ? Math.round((done.netRevenue / dayOfMonth) * daysInMonth) : 0,
    /** Gợi ý chế độ: chậm hơn 90% nhịp thì nên Tăng trưởng. */
    suggest: (expected > 0 && done.netRevenue / expected < 0.9 ? "tang-truong" : "giu-lai") as Mode,
  };
}

/** Bảng luật tự động với con số mặc định (đã chốt 06/12/2026). */
export const DEFAULT_RULES: [string, string][] = [
  ["ROAS hôm nay trên mục tiêu và dự kiến hết tiền trước 21h", "Tăng ngân sách 20% mỗi lần, tối đa 3 lần/ngày"],
  ["Tiêu chậm hơn nhịp bán thường ngày của shop", "Hạ ROAS mục tiêu 10%, không dưới ROAS sàn"],
  ["ROAS 3 ngày dưới mục tiêu", "Nâng ROAS 10%; 5 ngày vẫn kém thì báo xem giá, mã giảm giá, đánh giá"],
  ["ROAS dưới hoà vốn 2 ngày liền", "Không tự tắt, báo Gấp để bạn quyết"],
  ["2h–6h sáng và giờ bán kém (từ 14 ngày số theo giờ)", "Nâng ROAS tạm thời 15%, hết giờ trả lại"],
  ["Tổng chi chạm trần % chi phí quảng cáo của tháng", "Dừng tăng, cần bạn duyệt"],
  ["Hết tiền mà ROAS chưa đạt", "Đề nghị chờ duyệt: +20% / +30% / không tăng"],
  ["Sản phẩm còn dưới 7 ngày tồn kho", "Ngừng tăng tiền, nhắc nhập hàng"],
  ["Bạn sửa tay trên Shopee", "Đứng yên 1 tiếng rồi chỉnh tiếp từ số mới"],
  ["Giới hạn số lần sửa mỗi ngày của Shopee", "Đếm và chừa lại 2 lần cho bạn sửa tay"],
];
