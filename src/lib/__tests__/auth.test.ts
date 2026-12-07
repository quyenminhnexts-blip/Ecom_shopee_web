import { describe, expect, it } from "vitest";
import { authState, createSession, safeEqual, verifySession } from "../auth";

describe("auth", () => {
  it("phiên hợp lệ qua kiểm tra, sai chữ ký hoặc hết hạn thì không", async () => {
    const secret = "mot-chuoi-bi-mat-rat-dai-123";
    const now = 1_700_000_000_000;
    const t = await createSession(secret, now);
    expect(await verifySession(secret, t, now + 1000)).toBe(true);
    expect(await verifySession("chuoi-bi-mat-khac-nhau-456", t, now + 1000)).toBe(false);
    expect(await verifySession(secret, t, now + 31 * 86_400_000)).toBe(false);
    const [exp] = t.split(".");
    expect(await verifySession(secret, `${Number(exp) + 1}.${t.split(".")[1]}`, now)).toBe(false);
    expect(await verifySession(secret, undefined, now)).toBe(false);
    expect(await verifySession(secret, "rac", now)).toBe(false);
  });

  it("so sánh chuỗi không nhầm độ dài", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "a")).toBe(false);
  });

  it("chạy thật mà chưa cài mật khẩu thì khoá, chạy thử trên máy thì mở", () => {
    expect(authState({ NODE_ENV: "production" })).toBe("locked");
    expect(authState({ NODE_ENV: "production", APP_PASSWORD: "x", AUTH_SECRET: "ngan" })).toBe("locked");
    expect(authState({ NODE_ENV: "development" })).toBe("open");
    expect(authState({ NODE_ENV: "production", APP_PASSWORD: "x", AUTH_SECRET: "mot-chuoi-bi-mat-rat-dai" })).toBe("ready");
  });
});
