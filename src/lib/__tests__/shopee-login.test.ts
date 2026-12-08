import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { loadSecretKey, open, seal } from "../shopee-login/secret-box";
import { isOtp, statusTone } from "../shopee-login/status";
import { maskUsername, toView } from "../shopee-login/store";
import { readScreen } from "../../../worker/seller-centre";
import { findShop, shapeOf } from "../../../worker/discover";

describe("khoá mã mật khẩu", () => {
  const key = randomBytes(32);

  it("khoá rồi mở ra đúng chữ ban đầu, mỗi lần khoá ra chuỗi khác", () => {
    const a = seal(key, "mật-khẩu-123");
    expect(a).not.toContain("123");
    expect(seal(key, "mật-khẩu-123")).not.toBe(a);
    expect(open(key, a)).toBe("mật-khẩu-123");
  });

  it("sai chìa khoá hoặc dữ liệu bị sửa thì không mở được", () => {
    const a = seal(key, "abc");
    expect(() => open(randomBytes(32), a)).toThrow();
    const parts = a.split(".");
    parts[3] = Buffer.from("xyz").toString("base64url");
    expect(() => open(key, parts.join("."))).toThrow();
  });

  it("chìa khoá phải đủ 32 byte", () => {
    expect(loadSecretKey({})).toBeNull();
    expect(() => loadSecretKey({ WELLNEX_SECRET_KEY: Buffer.alloc(16).toString("base64") })).toThrow();
    expect(loadSecretKey({ WELLNEX_SECRET_KEY: key.toString("base64") })?.equals(key)).toBe(true);
  });
});

describe("trạng thái hiện cho chủ shop", () => {
  it("che tên đăng nhập", () => {
    expect(maskUsername("landtex.store")).toBe("lan•••ore");
    expect(maskUsername("abc")).toBe("a•••");
  });

  it("chưa có dòng nào = chưa kết nối; robot im quá 3 phút = chưa thấy robot", () => {
    expect(toView(null).status).toBe("chua_ket_noi");
    const now = new Date("2026-12-08T10:00:00Z");
    const row = {
      username: "landtex.store", password_enc: "x", session_enc: "y", status: "da_ket_noi" as const, status_note: null, otp_hint: null, otp_enc: null,
      otp_requested_at: null, shop_id: "1", shop_name: "Landtex", last_sync_at: null, robot_seen_at: "2026-12-08T09:58:30Z", sync_requested_at: null,
    };
    const v = toView(row, now);
    expect(v.robotOnline).toBe(true);
    expect(JSON.stringify(v)).not.toMatch(/password|session|"x"|"y"/);
    expect(toView({ ...row, robot_seen_at: "2026-12-08T09:50:00Z" }, now).robotOnline).toBe(false);
    expect(statusTone("mat_ket_noi")).toBe("t-bad");
  });

  it("mã xác minh 4–8 chữ số", () => {
    expect(isOtp("123456")).toBe(true);
    expect(isOtp("12a456")).toBe(false);
    expect(isOtp("12")).toBe(false);
  });
});

describe("robot đọc màn hình đăng nhập Shopee", () => {
  it("nhận ra sai mật khẩu, hỏi mã, đòi xác nhận", () => {
    expect(readScreen("tên đăng nhập hoặc mật khẩu không đúng", false)?.kind).toBe("failed");
    expect(readScreen("mã xác minh đã được gửi đến sđt ******789\n", true)).toEqual({ kind: "otp", hint: "sđt ******789" });
    expect(readScreen("vui lòng kiểm tra email để xác nhận đăng nhập", false)?.kind).toBe("confirm");
    expect(readScreen("đang tải", false)).toBeNull();
  });

  it("chỉ ghi hình dạng dữ liệu, không ghi giá trị thật", () => {
    expect(shapeOf({ buyer: "Nguyễn A", total: 120000, items: [{ n: "Gối" }, { n: "Ga" }] })).toEqual({ buyer: "string", total: "number", items: [{ n: "string" }] });
  });

  it("tìm shop_id và tên shop", () => {
    expect(findShop([{ data: { shop_id: 123456, shop_name: "Landtex" } }])).toEqual({ id: "123456", name: "Landtex" });
    expect(findShop([{ data: { id: 1 } }])).toBeNull();
  });
});
