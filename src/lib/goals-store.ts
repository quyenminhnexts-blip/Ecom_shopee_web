import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mode, MonthGoal } from "./goals";

/** Một mức giá vốn và tháng bắt đầu áp dụng (YYYY-MM). */
export interface CostEntry {
  from: string;
  cost: number;
}

export interface SavedGoals {
  goals: Record<string, MonthGoal>;
  costs: Record<string, CostEntry[]>;
  modes: Record<string, Mode>;
}

const MODES: Mode[] = ["giu-lai", "tang-truong", "xa-hang"];
export const isMode = (x: unknown): x is Mode => MODES.includes(x as Mode);

/** Đảm bảo shop có dòng trong bảng shops (các bảng khác trỏ tới đó). */
async function ensureShop(db: SupabaseClient, shopId: string, name: string) {
  const { error } = await db.from("shops").upsert({ id: shopId, name }, { ignoreDuplicates: true });
  if (error) throw error;
}

export async function loadSaved(db: SupabaseClient, shopId: string): Promise<SavedGoals> {
  const [g, c, m] = await Promise.all([
    db.from("month_goals").select("month, net_revenue, max_ad_cost, keep_profit").eq("shop_id", shopId),
    db.from("product_costs").select("product_name, effective_from, cost").eq("shop_id", shopId).order("effective_from"),
    db.from("product_modes").select("product_name, mode").eq("shop_id", shopId),
  ]);
  if (g.error) throw g.error;
  if (c.error) throw c.error;
  if (m.error) throw m.error;

  const out: SavedGoals = { goals: {}, costs: {}, modes: {} };
  for (const r of g.data ?? []) {
    out.goals[r.month] = { month: r.month, netRevenue: Number(r.net_revenue), maxAdCost: Number(r.max_ad_cost), keepProfit: Number(r.keep_profit) };
  }
  for (const r of c.data ?? []) {
    (out.costs[r.product_name] ??= []).push({ from: String(r.effective_from).slice(0, 7), cost: Number(r.cost) });
  }
  for (const r of m.data ?? []) if (isMode(r.mode)) out.modes[r.product_name] = r.mode;
  return out;
}

export async function saveGoal(db: SupabaseClient, shopId: string, shopName: string, g: MonthGoal) {
  await ensureShop(db, shopId, shopName);
  const { error } = await db.from("month_goals").upsert({
    shop_id: shopId,
    month: g.month,
    net_revenue: Math.round(g.netRevenue),
    max_ad_cost: g.maxAdCost,
    keep_profit: g.keepProfit,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** Lưu giá vốn (mỗi mục = một sản phẩm, một tháng bắt đầu áp dụng) và chế độ từng sản phẩm. */
export async function saveCostsAndModes(
  db: SupabaseClient,
  shopId: string,
  shopName: string,
  costs: { name: string; from: string; cost: number }[],
  modes: Record<string, Mode>,
) {
  await ensureShop(db, shopId, shopName);
  if (costs.length) {
    const { error } = await db.from("product_costs").upsert(costs.map((c) => ({ shop_id: shopId, product_name: c.name, effective_from: `${c.from}-01`, cost: Math.round(c.cost) })));
    if (error) throw error;
  }
  const rows = Object.entries(modes).map(([product_name, mode]) => ({ shop_id: shopId, product_name, mode, updated_at: new Date().toISOString() }));
  if (rows.length) {
    const { error } = await db.from("product_modes").upsert(rows);
    if (error) throw error;
  }
}
