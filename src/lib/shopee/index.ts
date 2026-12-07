import "server-only";
import { MockShopDataSource } from "./mock-source";
import { SHOPEE_HOSTS, ShopeeOpenPlatformSource } from "./open-platform";
import type { ShopDataSource } from "./types";

/**
 * Chọn nguồn dữ liệu theo biến môi trường SHOPEE_MODE:
 * - "mock" (mặc định): dữ liệu mẫu.
 * - "sandbox" / "live": gọi Shopee Open Platform, cần đủ các biến SHOPEE_*.
 */
export function getShopDataSource(): ShopDataSource {
  const mode = process.env.SHOPEE_MODE ?? "mock";
  if (mode === "mock") return new MockShopDataSource();
  if (mode !== "sandbox" && mode !== "live") throw new Error(`SHOPEE_MODE không hợp lệ: ${mode}`);

  const need = ["SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY", "SHOPEE_SHOP_ID", "SHOPEE_ACCESS_TOKEN"] as const;
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Thiếu biến môi trường: ${missing.join(", ")}`);

  return new ShopeeOpenPlatformSource({
    partnerId: Number(process.env.SHOPEE_PARTNER_ID),
    partnerKey: process.env.SHOPEE_PARTNER_KEY!,
    shopId: Number(process.env.SHOPEE_SHOP_ID),
    accessToken: process.env.SHOPEE_ACCESS_TOKEN!,
    host: SHOPEE_HOSTS[mode],
  });
}

export type * from "./types";
