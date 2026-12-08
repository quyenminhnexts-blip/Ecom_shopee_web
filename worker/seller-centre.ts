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

/** Còn đăng nhập không: mở trang chủ Kênh Người Bán, bị đẩy về trang đăng nhập là đã mất phiên. */
export async function isLoggedIn(page: Page): Promise<boolean> {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  return !page.url().includes("/account/signin");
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
  if (!page.url().includes("/account/signin")) return { kind: "ok" };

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
    if (url.startsWith(BASE) && !/\/account\/(signin|verify|login)/.test(url)) return { kind: "ok" };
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
