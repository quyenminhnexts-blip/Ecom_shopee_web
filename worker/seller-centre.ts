import type { Browser, BrowserContext, Page } from "playwright";

/**
 * Thao tác trên Kênh Người Bán Shopee (banhang.shopee.vn) bằng trình duyệt tự động.
 * Chỉ ĐỌC: đăng nhập, mở trang, đọc số. Không bấm sửa/xoá/tạo gì trong shop.
 *
 * Lưu ý: Shopee không công bố cấu trúc trang này và có thể đổi bất cứ lúc nào.
 * Các chỗ nhận dạng ô nhập / thông báo dưới đây cần kiểm tra lại sau lần đăng nhập thật đầu tiên.
 */
export const BASE = "https://banhang.shopee.vn";
const SIGNIN = `${BASE}/account/signin`;

export type LoginOutcome =
  | { kind: "ok" }
  | { kind: "otp"; hint: string | null }
  | { kind: "confirm" } // bấm xác nhận trong email/app Shopee
  | { kind: "failed"; note: string };

/** Giả làm trình duyệt Chrome bình thường trên máy tính, giờ và ngôn ngữ Việt Nam. */
export async function newContext(browser: Browser, storageState?: string): Promise<BrowserContext> {
  return browser.newContext({
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    viewport: { width: 1366, height: 820 },
    storageState: storageState ? JSON.parse(storageState) : undefined,
  });
}

export async function saveState(ctx: BrowserContext): Promise<string> {
  return JSON.stringify(await ctx.storageState());
}

/**
 * Còn đăng nhập thật không? Không dựa vào địa chỉ trang (Shopee vẫn có thể hiện trang mà chưa đăng nhập),
 * mà hỏi chính Shopee: API thông tin tài khoản phải trả về `data` có nội dung.
 * Trả về dữ liệu tài khoản (chỉ giữ trong bộ nhớ để tìm mã shop), hoặc null nếu chưa đăng nhập.
 */
export async function accountInfo(page: Page): Promise<Record<string, unknown> | null> {
  // Không tự gọi API: Shopee gắn thêm mã chống robot vào các lệnh gọi của chính trang web, tự gọi sẽ bị từ chối dù đã đăng nhập.
  // Thay vào đó mở lại trang chủ và đọc đúng phản hồi mà trang web tự gọi.
  const waiting = page
    .waitForResponse((r) => r.url().includes("/api/selleraccount/shop_info/"), { timeout: 25_000 })
    .catch(() => null);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const res = await waiting;
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  if (isBlockedUrl(page.url())) return null;
  if (!res) return null;
  const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
  const data = (body as { code?: number } | null)?.code === 0 || (body as { code?: number } | null)?.code === undefined ? body?.data : undefined;
  return data && typeof data === "object" && Object.keys(data).length > 0 ? (data as Record<string, unknown>) : null;
}

/** Shopee chặn vì nghi trình duyệt tự động: đẩy sang trang "xác minh lưu lượng" (shopee.vn/verify/traffic/...). */
export function isBlockedUrl(url: string): boolean {
  return /\/verify\/traffic/.test(url);
}

export async function isLoggedIn(page: Page): Promise<boolean> {
  return (await accountInfo(page)) !== null;
}

/** Chụp màn hình để chủ shop tự xem Shopee đang hiện gì. Chỉ lưu trên máy robot (thư mục bị bỏ qua khi đẩy code). */
export async function snapshot(page: Page, name: string): Promise<string> {
  const { mkdir } = await import("node:fs/promises");
  const dir = new URL("./may-hoc/", import.meta.url);
  await mkdir(dir, { recursive: true });
  const file = new URL(`./may-hoc/${name}.png`, import.meta.url);
  await page.screenshot({ path: file.pathname, fullPage: false }).catch(() => {});
  return file.pathname;
}

/** Địa chỉ trang đăng nhập/xác minh của Shopee. Shopee đã chuyển sang accounts.shopee.vn/seller/login nên nhận cả địa chỉ cũ lẫn mới. */
export function isSigninUrl(url: string): boolean {
  return /accounts\.shopee\.vn|\/account\/(signin|login|verify)|\/seller\/login/.test(url);
}

const pause = (min: number, max: number) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));

/** Gõ từng chữ như người thật, không dán một lần. */
async function typeSlow(page: Page, selector: string, text: string) {
  const el = page.locator(selector).first();
  await el.click();
  await el.fill("");
  await el.pressSequentially(text, { delay: 60 + Math.random() * 80 });
}

export async function login(page: Page, username: string, password: string): Promise<LoginOutcome> {
  await page.goto(SIGNIN, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  if (!isSigninUrl(page.url())) return { kind: "ok" };

  const userInput = 'input[name="loginKey"], input[autocomplete="username"], form input[type="text"]';
  const passInput = 'input[name="password"], input[type="password"]';
  await page.locator(userInput).first().waitFor({ timeout: 20_000 });
  await pause(500, 1200);
  await typeSlow(page, userInput, username);
  await pause(300, 800);
  await typeSlow(page, passInput, password);
  await pause(400, 900);
  await page.locator(passInput).first().press("Enter");

  return waitForOutcome(page, 45_000);
}

/** Sau khi bấm đăng nhập hoặc điền mã: chờ xem Shopee cho vào, hỏi mã, hay báo lỗi. */
export async function waitForOutcome(page: Page, timeoutMs: number): Promise<LoginOutcome> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    await pause(1500, 2000);
    const url = page.url();
    if (url.startsWith(BASE) && !isSigninUrl(url)) return { kind: "ok" };
    const text = (await page.locator("body").innerText().catch(() => "")).toLowerCase();
    const r = readScreen(text, await hasOtpInput(page));
    if (r) return r;
  }
  return { kind: "failed", note: "Shopee không phản hồi khi đăng nhập. Robot sẽ thử lại sau." };
}

async function hasOtpInput(page: Page): Promise<boolean> {
  return (await page.locator('input[autocomplete="one-time-code"], input[name*="otp" i], input[maxlength="6"]').count()) > 0;
}

/** Đọc chữ trên màn hình đăng nhập để đoán Shopee đang đòi gì. Tách riêng để kiểm thử. */
export function readScreen(text: string, otpInput: boolean): LoginOutcome | null {
  if (/(sai|không đúng|incorrect).{0,40}(mật khẩu|password)|(mật khẩu|password).{0,40}(sai|không đúng|incorrect)/.test(text))
    return { kind: "failed", note: "Shopee báo sai tên đăng nhập hoặc mật khẩu. Anh nhập lại ở đây." };
  if (/(tạm khoá|bị khóa|bị khoá|locked|banned)/.test(text))
    return { kind: "failed", note: "Shopee báo tài khoản đang bị khoá hoặc hạn chế. Anh đăng nhập Shopee trên điện thoại để kiểm tra." };
  if (/(kéo|trượt|captcha|xác minh hình|slide)/.test(text) && !otpInput)
    return { kind: "failed", note: "Shopee đòi giải hình xác minh. Robot chưa tự làm được bước này, anh thử kết nối lại sau 30 phút." };
  if (otpInput || /(mã xác minh|mã otp|verification code)/.test(text)) {
    const m = text.match(/(?:gửi (?:đến|tới)|sent to)\s*([^\n.]{3,40})/);
    return { kind: "otp", hint: m ? m[1].trim() : null };
  }
  if (/(liên kết xác minh|xác nhận đăng nhập|kiểm tra email|verification link|approve)/.test(text)) return { kind: "confirm" };
  return null;
}

export async function enterOtp(page: Page, code: string): Promise<LoginOutcome> {
  const box = page.locator('input[autocomplete="one-time-code"], input[name*="otp" i], input[maxlength="6"]').first();
  await box.click();
  await box.pressSequentially(code, { delay: 90 });
  await pause(400, 900);
  await box.press("Enter");
  const r = await waitForOutcome(page, 30_000);
  if (r.kind === "otp") return { kind: "failed", note: "Mã xác minh không đúng hoặc đã hết hạn. Anh bấm Kết nối lại để nhận mã mới." };
  return r;
}
