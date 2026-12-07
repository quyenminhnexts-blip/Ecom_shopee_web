/**
 * Đăng nhập bằng một mật khẩu của chủ shop.
 *
 * - APP_PASSWORD: mật khẩu chủ shop tự đặt.
 * - AUTH_SECRET: chuỗi bí mật dài, ngẫu nhiên, dùng để ký phiên (không phải mật khẩu).
 * Phiên là một cookie ký HMAC có hạn dùng, nên không cần lưu gì ở máy chủ.
 * Dùng Web Crypto để chạy được cả trong proxy lẫn route.
 * Sau này nhiều người bán thì thay bằng Supabase Auth.
 */
export const SESSION_COOKIE = "wellnex_phien";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** So sánh không lộ thông tin qua thời gian xử lý. */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export type AuthState = "open" | "locked" | "ready";

/**
 * - ready: đã cài mật khẩu và chuỗi ký, bắt đăng nhập.
 * - open: chưa cài gì và đang chạy thử trên máy (không phải production), cho vào tự do.
 * - locked: chạy thật mà chưa cài đủ: khoá hết, không để lộ số liệu.
 */
export function authState(env: Record<string, string | undefined> = process.env): AuthState {
  const ok = !!env.APP_PASSWORD && !!env.AUTH_SECRET && env.AUTH_SECRET.length >= 16;
  if (ok) return "ready";
  return env.NODE_ENV === "production" ? "locked" : "open";
}

export async function createSession(secret: string, now = Date.now()): Promise<string> {
  const exp = String(now + SESSION_DAYS * 86_400_000);
  return `${exp}.${await hmac(secret, `phien:${exp}`)}`;
}

export async function verifySession(secret: string, token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < now) return false;
  return safeEqual(sig, await hmac(secret, `phien:${exp}`));
}
