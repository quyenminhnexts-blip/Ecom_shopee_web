/**
 * Đăng nhập bằng tay một lần: mở cửa sổ Chrome thật, chủ shop tự gõ tài khoản, kéo hình, nhập mã.
 * Khi Shopee xác nhận đã vào, robot giữ lại phiên (khoá mã, lưu Supabase) để các lần sau lấy số mà không phải đăng nhập.
 * Chạy: npm run robot:dang-nhap  (cần .env như `npm run robot`; không cần mật khẩu Shopee).
 */
import { chromium } from "playwright";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadSecretKey } from "@/lib/shopee-login/secret-box";
import { robotSaveSession } from "@/lib/shopee-login/store";
import { discover, findShop } from "./discover";
import { accountInfo, BASE, newContext, saveState } from "./seller-centre";

const db = getSupabaseAdmin();
const key = loadSecretKey();
if (!db || !key) {
  console.error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc WELLNEX_SECRET_KEY");
  process.exit(1);
}

async function main() {
  const WAIT_MS = 10 * 60_000;
  const browser = await chromium.launch({ headless: false });
  const ctx = await newContext(browser);
  const page = await ctx.newPage();
  console.log("Đã mở cửa sổ Chrome. Anh đăng nhập Kênh Người Bán Shopee trong cửa sổ đó (kéo hình, nhập mã nếu Shopee hỏi).");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });

  const until = Date.now() + WAIT_MS;
  let account: Record<string, unknown> | null = null;
  while (Date.now() < until && !account) {
    await new Promise((r) => setTimeout(r, 8000));
    if (page.isClosed()) break;
    // Chỉ kiểm tra khi trang đã về Kênh Người Bán, để không làm gián đoạn lúc anh đang gõ. Mỗi lần kiểm tra mở lại trang chủ nên thử thưa hơn (8 giây).
    if (page.url().startsWith(BASE) && !/signin|login|verify|accounts\.shopee/.test(page.url())) account = await accountInfo(page).catch(() => null);
  }

  if (!account) {
    console.error("Chưa thấy đăng nhập xong (quá 10 phút hoặc đã đóng cửa sổ). Chạy lại lệnh này khi sẵn sàng.");
    await browser.close();
    return process.exit(2);
  }

  const { bodies } = await discover(ctx);
  await robotSaveSession(db!, key!, await saveState(ctx), findShop([account, ...bodies]) ?? undefined);
  console.log("Đã đăng nhập và lưu phiên. Có thể đóng cửa sổ này; chạy `npm run robot` để robot lấy số.");
  await browser.close();
}

main().catch((e) => {
  console.error("Lỗi:", e instanceof Error ? e.message : e);
  process.exit(1);
});
