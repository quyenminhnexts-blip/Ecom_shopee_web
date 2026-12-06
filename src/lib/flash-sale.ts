/**
 * Flash Sale: kiểu dữ liệu, khung giờ, kiểm tra lỗi và dữ liệu mẫu.
 * Khi nối Shopee: lấy khung giờ từ get_time_slot_id, tạo bằng create_shop_flash_sale.
 */
import type { CatalogProduct } from "./mock/catalog";

/* ---------- Kiểu dữ liệu ---------- */

export type Status = "len-lich" | "sap" | "dang" | "ket-thuc";

export interface FsVariant {
  name: string;
  stock: number;
  price: number;
  promoPrice: number;
  /** Giảm % so với giá gốc; null = chưa nhập. */
  discount: number | null;
  qty: number | null;
  /** Giới hạn đặt / khách / khung giờ; 0 = không giới hạn. */
  limit: number;
  active: boolean;
}

export interface FsItem {
  productId: string;
  name: string;
  sku: string;
  variants: FsVariant[];
}

export interface FlashSale {
  id: number;
  date: string; // dd/mm/yyyy
  slot: string; // "19:00 - 21:00"
  createdAt: string;
  status: Status;
  saved: boolean;
  items: FsItem[];
}

export const MAX_PER_SLOT = 10;
export const MAX_QTY = 2000;

/** Khung giờ Shopee mở cho từng ngày (mẫu: ngày lẻ có khung 30 phút). */
export function slotsForDay(i: number): string[] {
  const base = ["00:00 - 02:00", "02:00 - 09:00", "09:00 - 12:00", "12:00 - 15:00", "15:00 - 17:00", "17:00 - 19:00", "19:00 - 21:00", "21:00 - 00:00"];
  if (i % 3 !== 2) return base;
  return ["00:00 - 00:30", "00:30 - 01:00", "01:00 - 09:00", "09:00 - 10:00", "10:00 - 12:00", "12:00 - 12:30", "12:30 - 13:00", "13:00 - 15:00", "15:00 - 18:00", "18:00 - 21:00", "21:00 - 22:00", "22:00 - 00:00"];
}

export const fsPrice = (v: FsVariant) => (v.discount == null ? null : Math.round((v.price * (1 - v.discount / 100)) / 1000) * 1000);
export const range = (xs: number[], f: (n: number) => string) => {
  if (!xs.length) return "—";
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  return lo === hi ? f(lo) : `${f(lo)} – ${f(hi)}`;
};

export function toItem(p: CatalogProduct, discount: number | null = null, qty: number | null = null): FsItem {
  return {
    productId: p.id,
    name: p.name,
    sku: p.sku,
    variants: p.variants.map((v) => ({ ...v, discount, qty: qty == null ? null : Math.min(qty, v.stock), limit: 0, active: v.stock > 0 })),
  };
}

export function variantErrors(v: FsVariant, minDiscount: number): string[] {
  if (!v.active) return [];
  const e: string[] = [];
  if (v.discount == null) e.push("Chưa có giá Flash Sale");
  else if (v.discount < minDiscount) e.push(`Giảm ít hơn ${minDiscount}%`);
  if (v.qty == null || v.qty <= 0) e.push("Chưa có số lượng");
  else if (v.qty > v.stock) e.push(`Vượt tồn kho (${v.stock})`);
  return e;
}

/** Flash Sale mẫu cho danh sách. */
export function mockFlashSales(catalog: CatalogProduct[], days: { label: string }[], todayLabel: string, yesterdayLabel: string): FlashSale[] {
  const items = catalog.slice(0, 4).map((p, i) => toItem(p, [28.6, 21.1, 15, 32.5][i], 3));
  const mk = (id: number, date: string, slot: string, status: Status, saved = false): FlashSale => ({ id, date, slot, status, saved, createdAt: `08:36 ${yesterdayLabel}`, items });
  const out: FlashSale[] = [mk(1, todayLabel, "19:00 - 21:00", "dang"), mk(2, todayLabel, "21:00 - 00:00", "sap", true)];
  slotsForDay(0).slice(0, 6).forEach((s, i) => out.push(mk(10 + i, days[0].label, s, "sap")));
  ["15:00 - 17:00", "12:00 - 15:00", "09:00 - 12:00", "02:00 - 09:00", "00:00 - 02:00"].forEach((s, i) => out.push(mk(30 + i, todayLabel, s, "ket-thuc")));
  slotsForDay(0).slice(-3).forEach((s, i) => out.push(mk(50 + i, yesterdayLabel, s, "ket-thuc")));
  return out;
}


/** Dữ liệu cho màn Flash Sale: 7 ngày tới và danh sách mẫu. */
export function flashSaleProps(catalog: CatalogProduct[], todayKey: string, addDays: (k: string, n: number) => string) {
  const label = (k: string) => k.split("-").reverse().join("/");
  const days = Array.from({ length: 7 }, (_, i) => {
    const k = addDays(todayKey, i + 1);
    return { key: k, label: label(k) };
  });
  return { catalog, days, initial: mockFlashSales(catalog, days, label(todayKey), label(addDays(todayKey, -1))) };
}
