/**
 * Chạy thử bộ đọc số, KHÔNG ghi gì vào Supabase.
 * Mở cửa sổ Chrome bằng phiên đã lưu, xem 3 trang chỉ đọc, rồi in tóm tắt (số đơn, tổng tiền, trạng thái, tổng quảng cáo).
 * Không in tên khách hay địa chỉ. Chạy: npm run robot:thu
 */
import { chromium } from "playwright";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadSecretKey } from "@/lib/shopee-login/secret-box";
import { robotCheckIn } from "@/lib/shopee-login/store";
import { discover } from "./discover";
import { MONEY_SCALE, parseAds, parseOrders } from "./readers";
import { isLoggedIn, newContext } from "./seller-centre";

async function main() {
  const db = getSupabaseAdmin();
  const key = loadSecretKey();
  if (!db || !key) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc WELLNEX_SECRET_KEY");
  const job = await robotCheckIn(db, key);
  if (!job?.session) throw new Error("Chưa có phiên đăng nhập. Chạy npm run robot:dang-nhap trước.");

  const browser = await chromium.launch({ headless: false });
  try {
    const ctx = await newContext(browser, job.session);
    const page = await ctx.newPage();
    if (!(await isLoggedIn(page))) throw new Error("Phiên không còn hợp lệ, đăng nhập lại bằng npm run robot:dang-nhap");
    const { responses } = await discover(ctx);

    const o = parseOrders(responses);
    const byStatus: Record<string, number> = {};
    for (const x of o.orders) byStatus[x.status] = (byStatus[x.status] ?? 0) + 1;
    console.log("── Đơn hàng ──");
    console.log(`Số đơn đọc được: ${o.orders.length}`);
    console.log(`Tổng tiền gốc (Shopee ghi): ${o.rawTotalSum}  → chia ${MONEY_SCALE} = ${Math.round(o.rawTotalSum / MONEY_SCALE).toLocaleString("vi-VN")}đ`);
    console.log("Theo trạng thái:", byStatus);
    console.log("Trạng thái gốc chưa nhận ra:", o.unknownStatuses);
    console.log(`Thẻ đơn không có giờ tạo: ${o.withoutTime}/${o.orders.length}`);
    console.log("Số sản phẩm mỗi đơn (5 đơn đầu):", o.orders.slice(0, 5).map((x) => x.items.length));
    const times = o.orders.map((x) => x.createdAt.getTime());
    if (times.length) console.log("Đơn cũ nhất / mới nhất:", new Date(Math.min(...times)).toISOString(), new Date(Math.max(...times)).toISOString());

    const a = parseAds(responses);
    console.log("── Quảng cáo ──");
    console.log(`Số ngày có số liệu: ${a.ads.length}; mẫu khoá thời gian gốc: ${a.sampleKey}`);
    console.log(`Tổng chi phí gốc: ${a.rawCostSum} → ${Math.round(a.rawCostSum / MONEY_SCALE).toLocaleString("vi-VN")}đ`);
    console.log("Mỗi ngày (chi phí đ / doanh số QC đ / đơn):", a.ads.slice(-7).map((d) => `${d.date}: ${d.expense}/${d.gmv}/${d.orders}`));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error("Lỗi:", e instanceof Error ? e.message : e);
  process.exit(1);
});
