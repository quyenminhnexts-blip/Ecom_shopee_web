import { isMode, saveCostsAndModes, saveGoal } from "@/lib/goals-store";
import type { Mode } from "@/lib/goals";
import { getShopDataSource } from "@/lib/shopee";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * Lưu mục tiêu tháng / giá vốn / chế độ từ màn "Mục tiêu & giá vốn".
 * Body: { kind: "goal", goal } hoặc { kind: "costs", costs, modes }.
 * Chú ý: app chưa có đăng nhập, nên trước khi đưa lên mạng thật phải thêm đăng nhập cho đường này.
 */
const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const isMoney = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1e12;
const isRate = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status });

export async function POST(request: Request) {
  const db = getSupabaseAdmin();
  if (!db) return fail("Chưa cấu hình Supabase", 503);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Dữ liệu gửi lên không đọc được", 400);
  }

  try {
    const shop = await getShopDataSource().getShopInfo();
    if (body.kind === "goal") {
      const g = body.goal as Record<string, unknown> | undefined;
      if (!g || !isMonth(g.month) || !isMoney(g.netRevenue) || !isRate(g.maxAdCost) || !isRate(g.keepProfit)) return fail("Mục tiêu không hợp lệ", 400);
      await saveGoal(db, shop.shopId, shop.name, { month: g.month, netRevenue: g.netRevenue, maxAdCost: g.maxAdCost, keepProfit: g.keepProfit });
      return Response.json({ ok: true });
    }
    if (body.kind === "costs") {
      const costs = Array.isArray(body.costs) ? body.costs : null;
      const rawModes = body.modes && typeof body.modes === "object" ? (body.modes as Record<string, unknown>) : {};
      if (!costs) return fail("Giá vốn không hợp lệ", 400);
      const okCosts: { name: string; from: string; cost: number }[] = [];
      for (const c of costs as Record<string, unknown>[]) {
        if (typeof c?.name !== "string" || !c.name || !isMonth(c.from) || !isMoney(c.cost)) return fail("Giá vốn không hợp lệ", 400);
        okCosts.push({ name: c.name, from: c.from, cost: c.cost });
      }
      const modes: Record<string, Mode> = {};
      for (const [name, m] of Object.entries(rawModes)) {
        if (!isMode(m)) return fail("Chế độ không hợp lệ", 400);
        modes[name] = m;
      }
      await saveCostsAndModes(db, shop.shopId, shop.name, okCosts, modes);
      return Response.json({ ok: true });
    }
    return fail("Yêu cầu không hợp lệ", 400);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Không lưu được", 500);
  }
}
