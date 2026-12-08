/**
 * "Học" trang chi tiết đơn hàng (chỉ đọc): mở danh sách đơn, bấm vào đơn đầu tiên, ghi lại HÌNH DẠNG dữ liệu
 * (tên trường + kiểu, KHÔNG ghi giá trị thật) để viết bộ đọc giờ đặt, phí sàn, tỉnh, lý do huỷ.
 * Kết quả lưu ở worker/may-hoc/chi-tiet-don.json (chỉ ở máy). Chạy: npm run robot:hoc-don
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadSecretKey } from "@/lib/shopee-login/secret-box";
import { robotCheckIn } from "@/lib/shopee-login/store";
import { shapeOf } from "./discover";
import { BASE, isLoggedIn, newContext } from "./seller-centre";

/** Liệt kê đường dẫn của mọi trường lá. */
function paths(v: unknown, prefix = "", out: string[] = []): string[] {
  if (Array.isArray(v)) return v.length ? paths(v[0], `${prefix}[]`, out) : out;
  if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) paths(x, prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  out.push(`${prefix}: ${v}`);
  return out;
}

async function main() {
  const db = getSupabaseAdmin();
  const key = loadSecretKey();
  if (!db || !key) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc WELLNEX_SECRET_KEY");
  const job = await robotCheckIn(db, key);
  if (!job?.session) throw new Error("Chưa có phiên đăng nhập.");
  const browser = await chromium.launch({ headless: false });
  try {
    const ctx = await newContext(browser, job.session);
    const page = await ctx.newPage();
    if (!(await isLoggedIn(page))) throw new Error("Phiên không còn hợp lệ");
    const found: { path: string; shape: unknown }[] = [];
    let on = false;
    page.on("response", async (res) => {
      if (!on) return;
      const u = new URL(res.url());
      if (!u.pathname.startsWith("/api/") || !(res.headers()["content-type"] ?? "").includes("json")) return;
      try {
        found.push({ path: u.pathname, shape: shapeOf(await res.json()) });
      } catch {
        /* bỏ qua */
      }
    });
    await page.goto(`${BASE}/portal/sale/order`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(3000);
    on = true;
    // Bấm vào mã đơn đầu tiên (link tới trang chi tiết đơn).
    const link = page.locator('a[href*="/portal/sale/order/"]').first();
    if ((await link.count()) === 0) throw new Error("Không thấy link chi tiết đơn trên trang");
    await link.click();
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(4000);
    mkdirSync("worker/may-hoc", { recursive: true });
    writeFileSync("worker/may-hoc/chi-tiet-don.json", JSON.stringify(found, null, 1));
    console.log("Địa chỉ trang chi tiết:", new URL(page.url()).pathname);
    for (const f of found) {
      const hits = paths(f.shape).filter((p) => /time|date|fee|commission|service|income|escrow|amount|province|state|cancel|reason|voucher|discount|payment|price/i.test(p));
      console.log(`\n${f.path}  (${hits.length} trường liên quan)`);
      for (const h of hits.slice(0, 60)) console.log("  ", h);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error("Lỗi:", e instanceof Error ? e.message : e);
  process.exit(1);
});
