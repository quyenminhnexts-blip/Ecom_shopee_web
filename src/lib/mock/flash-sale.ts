import { PRODUCTS } from "../shopee/mock-source";

const STOCK = [120, 85, 60, 40];

/** Sản phẩm mẫu cho Flash Sale (giá và tồn kho). */
export function fsProducts() {
  return PRODUCTS.map((p, i) => ({ name: p.name, price: p.price, stock: STOCK[i] ?? 50 }));
}
