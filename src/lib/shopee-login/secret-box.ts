import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Khoá mã mật khẩu Shopee, mã xác minh và phiên đăng nhập trước khi lưu vào Supabase.
 *
 * - Thuật toán AES-256-GCM: vừa giấu nội dung, vừa phát hiện nếu ai sửa dữ liệu.
 * - Chìa khoá nằm ở biến môi trường WELLNEX_SECRET_KEY (32 byte, dạng base64),
 *   đặt giống nhau ở Vercel và ở máy chủ robot. Supabase chỉ giữ bản đã khoá,
 *   nên lộ cơ sở dữ liệu cũng không đọc được mật khẩu.
 * - Tạo chìa khoá mới: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
 *
 * File này không gắn `server-only` vì robot (chạy ngoài Next.js) cũng dùng chung.
 * Nó dùng node:crypto nên không thể lọt vào code chạy trên trình duyệt.
 */

const VERSION = "v1";

export function loadSecretKey(env: Record<string, string | undefined> = process.env): Buffer | null {
  const raw = env.WELLNEX_SECRET_KEY;
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("WELLNEX_SECRET_KEY phải là 32 byte dạng base64");
  return key;
}

/** Khoá một chuỗi. Kết quả dạng `v1.<iv>.<tag>.<dữ liệu>` (base64url). Mỗi lần khoá ra chuỗi khác nhau. */
export function seal(key: Buffer, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [VERSION, iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** Mở chuỗi đã khoá. Sai chìa khoá hoặc dữ liệu bị sửa thì báo lỗi. */
export function open(key: Buffer, sealed: string): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== VERSION || !iv || !tag || data === undefined) throw new Error("Dữ liệu khoá không đúng định dạng");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}
