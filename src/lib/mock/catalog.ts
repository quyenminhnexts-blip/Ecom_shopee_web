/**
 * Danh mục sản phẩm mẫu, có phân loại (màu/size), tồn kho, giá gốc, giá khuyến mãi và giá vốn.
 * Khi nối Shopee: lấy từ API sản phẩm (get_item_list, get_model_list). Giá vốn do chủ shop nhập.
 */
export interface Variant {
  name: string;
  stock: number;
  price: number;
  promoPrice: number;
}

export interface CatalogProduct {
  id: string;
  sku: string;
  name: string;
  createdAt: string;
  sold: number;
  /** Giá vốn một sản phẩm (đồng). */
  cost: number;
  variants: Variant[];
}

const v = (name: string, stock: number, price: number, promoPrice: number): Variant => ({ name, stock, price, promoPrice });

export const CATALOG: CatalogProduct[] = [
  {
    id: "52771832256",
    sku: "LT-GOI01",
    name: "Ruột gối cao su non Landtex",
    createdAt: "18/11/2026",
    sold: 6,
    cost: 190_000,
    variants: [v("1 chiếc", 15, 740_000, 528_000), v("Combo 2 chiếc", 12, 1_480_000, 999_000)],
  },
  {
    id: "49907051674",
    sku: "LT-GA544",
    name: "Ga chun chống thấm cotton Landtex",
    createdAt: "11/03/2026",
    sold: 31,
    cost: 170_000,
    variants: [
      v("1m2 Trắng", 22, 590_000, 459_000),
      v("1m2 Xám", 19, 590_000, 459_000),
      v("1m6 Trắng", 19, 690_000, 539_000),
      v("1m6 Xám", 18, 690_000, 539_000),
      v("1m8 Trắng", 20, 790_000, 619_000),
      v("1m8 Xám", 18, 790_000, 619_000),
      v("2m2 Trắng", 16, 890_000, 699_000),
      v("2m2 Xám", 18, 890_000, 699_000),
    ],
  },
  {
    id: "53257148170",
    sku: "LT-BO560",
    name: "Bộ chăn ga gối Tencel lụa 4 món Landtex",
    createdAt: "13/03/2026",
    sold: 102,
    cost: 520_000,
    variants: [
      v("1m6 x 2m", 30, 1_390_000, 1_090_000),
      v("1m8 x 2m", 42, 1_590_000, 1_240_000),
      v("2m x 2m2", 35, 1_790_000, 1_390_000),
      v("2m2 x 2m4", 25, 1_990_000, 1_540_000),
    ],
  },
  {
    id: "53257148171",
    sku: "LT-CH561",
    name: "Chăn lông vũ nhân tạo 4 mùa Landtex",
    createdAt: "13/03/2026",
    sold: 23,
    cost: 640_000,
    variants: [v("2m x 2m2", 17, 1_990_000, 1_550_000)],
  },
  {
    id: "41122009871",
    sku: "LT-VG01",
    name: "Vỏ gối nằm cotton Landtex",
    createdAt: "20/10/2026",
    sold: 21,
    cost: 45_000,
    variants: [v("Trắng", 60, 120_000, 89_000), v("Xám", 41, 120_000, 89_000)],
  },
  {
    id: "41122009872",
    sku: "LT-GOM02",
    name: "Gối ôm lông cừu nhân tạo Landtex",
    createdAt: "02/09/2026",
    sold: 0,
    cost: 70_000,
    variants: [v("Xám", 0, 190_000, 159_000)],
  },
];

/** Giá vốn theo tên sản phẩm (dùng cho Lãi lỗ). */
export const COST_BY_NAME: Record<string, number> = Object.fromEntries(CATALOG.map((p) => [p.name, p.cost]));
