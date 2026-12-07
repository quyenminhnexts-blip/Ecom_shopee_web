import type { ShopDataSource } from "./shopee/types";
import { computeMetrics } from "./metrics";
import { toTimeRange } from "./range";
import { vnDateKey } from "./time";
import { PRODUCTS } from "./shopee/mock-source";
import { COST_BY_NAME } from "./mock/catalog";
import { loadSaved, type SavedGoals } from "./goals-store";
import { getSupabaseAdmin } from "./supabase/server";

/** Số liệu cho màn Mục tiêu & giá vốn: số đã đạt từ đầu tháng tới hôm nay và danh sách sản phẩm. */
export async function loadGoalsData(src: ShopDataSource, now: Date) {
  const today = vnDateKey(now);
  const month = today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const range = toTimeRange(`${month}-01`, today);
  const [orders, ads] = await Promise.all([src.getOrders(range), src.getAdDailyPerformance(range)]);
  const mt = computeMetrics(orders, ads);
  // Có Supabase thì đọc số đã lưu; chưa có thì dùng số mẫu và nút Lưu chỉ báo là bản dùng thử.
  const db = getSupabaseAdmin();
  // Đọc lỗi (Supabase sai khoá, thiếu quyền…) thì vẫn mở được màn bằng số mẫu và báo là chưa lưu được.
  let saved: SavedGoals = { goals: {}, costs: {}, modes: {} };
  let canSave = !!db;
  if (db) {
    try {
      saved = await loadSaved(db, (await src.getShopInfo()).shopId);
    } catch (e) {
      console.error("Không đọc được mục tiêu/giá vốn đã lưu:", e);
      canSave = false;
    }
  }
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return {
    month,
    nextMonth: next,
    dayOfMonth: Number(today.slice(8, 10)),
    daysInMonth,
    canSave,
    saved,
    done: { netRevenue: mt.netRevenue, adSpend: mt.adSpend },
    // Khi nối Shopee: giá bán lấy từ API sản phẩm, giá vốn từ bảng chủ shop nhập (Supabase).
    products: PRODUCTS.map((p) => ({ name: p.name, price: p.price, cost: COST_BY_NAME[p.name] ?? Math.round(p.price * 0.4) })),
  };
}

export type GoalsData = Awaited<ReturnType<typeof loadGoalsData>>;
