import type { BrowserContext } from "playwright";
import { BASE } from "./seller-centre";
import { parseOrderDetail, type OrderDetail } from "./readers";

/**
 * Mở trang chi tiết từng đơn (chỉ đọc) để lấy giờ đặt thật, lý do huỷ, giá từng món.
 * Mỗi lần chỉ mở vài đơn, cách nhau vài giây, để giống người dùng thật.
 */
export async function fetchOrderDetails(ctx: BrowserContext, targets: { sn: string; path: string }[]): Promise<Map<string, OrderDetail>> {
  const out = new Map<string, OrderDetail>();
  const page = await ctx.newPage();
  try {
    for (const t of targets) {
      try {
        const wait = page.waitForResponse((r) => r.url().includes("/api/v3/order/get_one_order"), { timeout: 20_000 });
        await page.goto(`${BASE}${t.path}`, { waitUntil: "domcontentloaded" });
        const res = await wait;
        const d = parseOrderDetail(await res.json());
        if (d) out.set(t.sn, d);
      } catch {
        /* đơn này lần sau thử lại */
      }
      await new Promise((r) => setTimeout(r, 3000 + Math.random() * 4000));
    }
  } finally {
    await page.close();
  }
  return out;
}
