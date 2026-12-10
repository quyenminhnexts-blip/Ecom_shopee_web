import "server-only";
import { MockShopDataSource } from "./mock-source";
import { SHOPEE_HOSTS, ShopeeOpenPlatformSource } from "./open-platform";
import { Quantri360Source } from "./quantri360";
import type { ShopDataSource } from "./types";

/**
 * Chọn nguồn dữ liệu theo biến môi trường SHOPEE_MODE:
 * - "mock" (mặc định): dữ liệu mẫu.
 * - "sandbox" / "live": gọi Shopee Open Platform, cần đủ các biến SHOPEE_*.
 * - "quantri360": gọi Shopee qua nhà cung cấp Quantri360, cần QUANTRI360_API_KEY.
 */
export function getShopDataSource(opts: { accessToken?: string } = {}): ShopDataSource {
  const mode = process.env.SHOPEE_MODE ?? "mock";
  if (mode === "mock") return new MockShopDataSource();
  if (mode === "quantri360") {
    const apiKey = process.env.QUANTRI360_API_KEY;
    if (!apiKey) throw new Error("Thiếu biến môi trường: QUANTRI360_API_KEY");
    return new Quantri360Source({ apiKey, adsApiKey: process.env.QUANTRI360_ADS_API_KEY, shopId: process.env.QUANTRI360_SHOP_ID });
  }
  if (mode !== "sandbox" && mode !== "live") throw new Error(`SHOPEE_MODE không hợp lệ: ${mode}`);

  const need: string[] = ["SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY", "SHOPEE_SHOP_ID"] as const;
  const missing: string[] = need.filter((k) => !process.env[k]);
  const accessToken = opts.accessToken ?? process.env.SHOPEE_ACCESS_TOKEN;
  if (!accessToken) missing.push("SHOPEE_ACCESS_TOKEN");
  if (missing.length) throw new Error(`Thiếu biến môi trường: ${missing.join(", ")}`);

  return new ShopeeOpenPlatformSource({
    partnerId: Number(process.env.SHOPEE_PARTNER_ID),
    partnerKey: process.env.SHOPEE_PARTNER_KEY!,
    shopId: Number(process.env.SHOPEE_SHOP_ID),
    accessToken: accessToken!,
    host: SHOPEE_HOSTS[mode],
  });
}

export type * from "./types";
