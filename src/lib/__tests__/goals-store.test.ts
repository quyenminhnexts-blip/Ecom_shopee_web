import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSaved, saveCostsAndModes } from "../goals-store";

/** Supabase giả: mỗi bảng trả về sẵn các dòng; ghi lại các lệnh upsert. */
function fakeDb(tables: Record<string, unknown[]>) {
  const upserts: { table: string; rows: unknown }[] = [];
  const db = {
    from(table: string) {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        upsert: async (rows: unknown) => {
          upserts.push({ table, rows });
          return { error: null };
        },
        then: (res: (v: unknown) => unknown) => res({ data: tables[table] ?? [], error: null }),
      };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, upserts };
}

describe("goals-store", () => {
  it("đọc mục tiêu, giá vốn theo thời điểm và chế độ", async () => {
    const { db } = fakeDb({
      month_goals: [{ month: "2026-12", net_revenue: "130000000", max_ad_cost: "0.2000", keep_profit: "0.1500" }],
      product_costs: [
        { product_name: "Gối", effective_from: "2026-01-01", cost: 190000 },
        { product_name: "Gối", effective_from: "2026-12-01", cost: 200000 },
      ],
      product_modes: [{ product_name: "Gối", mode: "xa-hang" }, { product_name: "Ga", mode: "bậy" }],
    });
    const s = await loadSaved(db, "s1");
    expect(s.goals["2026-12"]).toEqual({ month: "2026-12", netRevenue: 130_000_000, maxAdCost: 0.2, keepProfit: 0.15 });
    expect(s.costs["Gối"]).toEqual([{ from: "2026-01", cost: 190000 }, { from: "2026-12", cost: 200000 }]);
    expect(s.modes).toEqual({ Gối: "xa-hang" });
  });

  it("lưu giá vốn: ngày áp dụng là mùng 1 của tháng, làm tròn đồng", async () => {
    const { db, upserts } = fakeDb({});
    await saveCostsAndModes(db, "s1", "Landtex", [{ name: "Gối", from: "2026-12", cost: 200000.4 }], { Gối: "giu-lai" });
    const costs = upserts.find((u) => u.table === "product_costs")!.rows as Record<string, unknown>[];
    expect(costs[0]).toEqual({ shop_id: "s1", product_name: "Gối", effective_from: "2026-12-01", cost: 200000 });
  });
});
