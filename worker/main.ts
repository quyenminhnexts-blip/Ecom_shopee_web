/**
 * Robot WellNex: chạy liên tục trên máy chủ ở Việt Nam.
 *
 * Cứ vài giây ghé Supabase xem chủ shop cần gì (đăng nhập, nhập mã, lấy số),
 * rồi dùng trình duyệt tự động thao tác trên Kênh Người Bán Shopee.
 * Chạy: npm run robot   (cần các biến môi trường trong file .env, xem worker/README.md)
 */
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadSecretKey } from "@/lib/shopee-login/secret-box";
import { OTP_TIMEOUT_MS } from "@/lib/shopee-login/status";
import {
  robotAskOtp,
  robotCheckIn,
  robotClearOtp,
  robotGetShop,
  robotLostConnection,
  robotSaveSession,
  robotSetStatus,
  robotSynced,
  type RobotJob,
} from "@/lib/shopee-login/store";
import { accountInfo, enterOtp, isBlockedUrl, isLoggedIn, login, newContext, saveState, snapshot, waitForOutcome, type LoginOutcome } from "./seller-centre";
import { discover, findShop } from "./discover";
import { parseAds, parseCampaignAds, parseOrders } from "./readers";
import { fetchOrderDetails } from "./order-details";
import { readFile } from "node:fs/promises";
import { MemoryShopDataSource } from "@/lib/shopee/memory-source";
import { syncShop } from "@/lib/sync";

const TICK_MS = 5_000;
/** Lấy số khoảng 1 giờ một lần, lệch ngẫu nhiên vài phút cho giống người. */
const SYNC_EVERY_MS = 60 * 60_000;
const jitter = () => Math.round((Math.random() - 0.5) * 10 * 60_000);

const db = getSupabaseAdmin();
const key = loadSecretKey();
if (!db || !key) {
  console.error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc WELLNEX_SECRET_KEY");
  process.exit(1);
}

let browser: Browser | null = null;
let ctx: BrowserContext | null = null;
let page: Page | null = null;
let nextSyncAt = 0;
let confirmSince = 0;

const log = (...a: unknown[]) => console.log(new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }), ...a);

async function openBrowser(session: string | null) {
  await closeBrowser();
  // Mặc định MỞ CỬA SỔ: chế độ chạy ẩn mang dấu "HeadlessChrome" nên Shopee nhận ra là robot và chặn.
  // Trên máy chủ không có màn hình thì chạy bằng xvfb-run, không đặt ROBOT_AN_CUA_SO.
  browser = await chromium.launch({ headless: process.env.ROBOT_AN_CUA_SO === "1" });
  ctx = await newContext(browser, session ?? undefined);
  page = await ctx.newPage();
}

async function closeBrowser() {
  await browser?.close().catch(() => {});
  browser = ctx = page = null;
}

/** Xử lý kết quả đăng nhập / điền mã. */
async function handle(outcome: LoginOutcome) {
  if (outcome.kind === "ok") {
    // Chỉ tin là đã vào khi chính Shopee xác nhận tài khoản; địa chỉ trang không đủ.
    const account = await accountInfo(page!);
    log("Địa chỉ trang sau đăng nhập:", page!.url());
    if (!account) {
      const shot = await snapshot(page!, "sau-dang-nhap");
      await robotLostConnection(db!, "Shopee chưa cho robot vào thật (trang vẫn như chưa đăng nhập). Anh bấm Kết nối lại sau ít phút, hoặc đăng nhập Shopee trên điện thoại xem có thông báo gì không.");
      await closeBrowser();
      log("Shopee không xác nhận tài khoản, đã chụp màn hình:", shot);
      return;
    }
    const { bodies } = await discover(ctx!);
    await robotSaveSession(db!, key!, await saveState(ctx!), findShop([account, ...bodies]) ?? undefined);
    nextSyncAt = 0;
    log("Đăng nhập thành công, Shopee đã xác nhận tài khoản");
  } else if (outcome.kind === "otp") {
    await robotAskOtp(db!, outcome.hint);
    log("Shopee hỏi mã xác minh, chờ chủ shop nhập");
  } else if (outcome.kind === "confirm") {
    confirmSince = Date.now();
    await robotSetStatus(db!, "cho_email");
    log("Shopee đòi xác nhận qua email/app");
  } else {
    // Chụp màn hình trước khi đóng trình duyệt, để biết Shopee đang hiện gì (ảnh chỉ nằm trên máy robot).
    const shot = page ? await snapshot(page, "that-bai") : null;
    log("Địa chỉ trang lúc thất bại:", page?.url() ?? "(không có)");
    await robotLostConnection(db!, outcome.note);
    await closeBrowser();
    log("Không đăng nhập được:", outcome.note, shot ? `Ảnh: ${shot}` : "");
  }
}

async function tick() {
  const job: RobotJob | null = await robotCheckIn(db!, key!);
  if (!job) {
    if (browser) await closeBrowser(); // chủ shop đã ngắt kết nối
    return;
  }

  switch (job.status) {
    case "cho_robot": {
      await robotSetStatus(db!, "dang_dang_nhap");
      await openBrowser(null);
      return handle(await login(page!, job.username, job.password));
    }
    case "da_nhap_ma": {
      if (!page || !job.otp) return robotLostConnection(db!, "Robot khởi động lại giữa chừng. Anh bấm Kết nối lại để nhận mã mới.");
      const code = job.otp;
      await robotClearOtp(db!);
      return handle(await enterOtp(page, code));
    }
    case "cho_ma": {
      if (!page || (job.otpRequestedAt && Date.now() - job.otpRequestedAt.getTime() > OTP_TIMEOUT_MS)) {
        await closeBrowser();
        return robotLostConnection(db!, "Quá 10 phút chưa nhập mã xác minh. Anh bấm Kết nối lại để nhận mã mới.");
      }
      return;
    }
    case "cho_email": {
      if (!page || Date.now() - confirmSince > OTP_TIMEOUT_MS) {
        await closeBrowser();
        return robotLostConnection(db!, "Quá 10 phút chưa xác nhận đăng nhập. Anh bấm Kết nối lại.");
      }
      const r = await waitForOutcome(page, 4_000);
      if (r.kind !== "failed") return handle(r);
      return;
    }
    case "da_ket_noi": {
      if (!job.syncRequested && Date.now() < nextSyncAt) return;
      if (!page) await openBrowser(job.session);
      if (!(await isLoggedIn(page!))) {
        const blocked = isBlockedUrl(page!.url());
        const shot = await snapshot(page!, "mat-phien");
        await closeBrowser();
        log("Không còn phiên đăng nhập hợp lệ", blocked ? "(Shopee nghi là robot)" : "", `Ảnh: ${shot}`);
        // Không tự đăng nhập lại bằng mật khẩu: dễ bị Shopee nghi và có thể vào nhầm shop. Chủ shop đăng nhập lại bằng cửa sổ robot.
        return robotLostConnection(
          db!,
          blocked
            ? "Shopee nghi ngờ trình duyệt tự động và yêu cầu xác minh. Robot đã dừng, không tự đăng nhập lại. Anh đăng nhập lại bằng cửa sổ robot (npm run robot:dang-nhap)."
            : "Phiên đăng nhập Shopee đã hết hạn. Anh đăng nhập lại bằng cửa sổ robot (npm run robot:dang-nhap).",
        );
      }
      await pullData();
      await robotSaveSession(db!, key!, await saveState(ctx!));
      await robotSynced(db!);
      nextSyncAt = Date.now() + SYNC_EVERY_MS + jitter();
      return;
    }
    case "dang_dang_nhap": {
      // Chỉ gặp khi lần đăng nhập trước bị lỗi giữa chừng. Không tự thử lại để tránh Shopee nghi ngờ.
      if (!page) return robotLostConnection(db!, "Lần đăng nhập trước bị gián đoạn. Anh bấm Kết nối lại.");
      return;
    }
    default:
      return; // mat_ket_noi: chờ chủ shop
  }
}

/**
 * Lấy số. Bản đầu: robot "học" cấu trúc trang và lưu bản hình dạng (không có số thật) vào worker/may-hoc/,
 * để viết phần đọc đơn hàng và quảng cáo chính xác. Xong bước đó thì ghi số vào Supabase qua syncShop().
 */
async function pullData() {
  const { captured, responses } = await discover(ctx!);
  await mkdir(new URL("./may-hoc/", import.meta.url), { recursive: true });
  const file = new URL(`./may-hoc/${new Date().toISOString().slice(0, 10)}.json`, import.meta.url);
  await writeFile(file, JSON.stringify(captured, null, 2));
  log(`Đã ghi ${captured.length} mẫu cấu trúc vào ${file.pathname}`);

  // Ghi số vào Supabase chỉ khi chủ shop bật ROBOT_GHI_SO=1 (sau khi đã so số thử bằng `npm run robot:thu`).
  if (process.env.ROBOT_GHI_SO !== "1") return;
  const shop = await robotGetShop(db!);
  if (!shop) return log("Chưa biết mã shop nên chưa ghi số.");
  const { orders, withoutTime, unknownStatuses, detailPaths } = parseOrders(responses);

  // Mở chi tiết các đơn chưa đọc (mới nhất trước, tối đa 12 đơn mỗi lần) để có giờ đặt thật, lý do huỷ, giá từng món.
  const doneFile = new URL("./may-hoc/da-doc-chi-tiet.json", import.meta.url);
  const done = new Set<string>(JSON.parse(await readFile(doneFile, "utf8").catch(() => "[]")));
  const todo = [...orders]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .filter((o) => !done.has(o.orderSn) && detailPaths.has(o.orderSn))
    .slice(0, 12)
    .map((o) => ({ sn: o.orderSn, path: detailPaths.get(o.orderSn)! }));
  const details = await fetchOrderDetails(ctx!, todo);
  for (const o of orders) {
    const d = details.get(o.orderSn);
    if (!d) continue;
    if (d.createdAt) o.createdAt = d.createdAt;
    if (d.cancelReason) o.cancelReason = d.cancelReason;
    if (d.items.length) o.items = d.items;
    done.add(o.orderSn);
  }
  await writeFile(doneFile, JSON.stringify([...done]));

  // Quảng cáo: có số từng chiến dịch của ngày nào thì thay dòng "toàn shop" của ngày đó (tránh cộng đôi).
  const campaigns = parseCampaignAds(responses);
  const campaignDates = [...new Set(campaigns.map((c) => c.date))];
  let { ads } = parseAds(responses);
  ads = [...ads.filter((a) => !campaignDates.includes(a.date)), ...campaigns];
  if (campaignDates.length) {
    await db!.from("ad_daily_performance").delete().eq("shop_id", shop.id).eq("campaign_id", "shop").in("date", campaignDates);
  }
  const src = new MemoryShopDataSource({ shopId: shop.id, name: shop.name, source: "shopee" }, orders, ads);
  // Đơn mới đọc được ở trang đầu danh sách, nên lấy rộng 31 ngày để không bỏ sót.
  const r = await syncShop(src, db!, 31);
  log(`Đã ghi ${r.orders} đơn (mở chi tiết ${details.size}/${todo.length}) và ${r.ads} dòng quảng cáo, ${campaigns.length} dòng theo chiến dịch (đơn không có ngày: ${withoutTime}, trạng thái lạ: ${unknownStatuses.length})`);
}

async function loop() {
  log("Robot WellNex bắt đầu chạy");
  for (;;) {
    try {
      await tick();
      await new Promise((r) => setTimeout(r, TICK_MS));
    } catch (e) {
      // Lỗi bất ngờ (mạng, Shopee đổi trang…): nghỉ 5 phút rồi mới thử lại, không dồn dập.
      log("Lỗi, nghỉ 5 phút:", e instanceof Error ? e.message : ((e as { message?: string })?.message ?? e));
      await closeBrowser();
      await new Promise((r) => setTimeout(r, 5 * 60_000));
    }
  }
}

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => void closeBrowser().then(() => process.exit(0)));
void loop();
