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
    sku: "MZ-JS01",
    name: "Đai bảo vệ xương bánh chè Mizuno JointStrap",
    createdAt: "18/11/2026",
    sold: 6,
    cost: 210_000,
    variants: [v("1 cái", 15, 740_000, 528_000), v("Combo 2 cái", 12, 1_480_000, 999_000)],
  },
  {
    id: "49907051674",
    sku: "C2CSB544",
    name: "Bó đầu gối Mizuno ZenK thoáng khí",
    createdAt: "11/03/2026",
    sold: 31,
    cost: 190_000,
    variants: [
      v("1 cái Đen S", 22, 1_140_000, 899_000),
      v("1 cái Đen M", 19, 1_140_000, 899_000),
      v("1 cái Đen L", 19, 1_140_000, 899_000),
      v("1 cái Trắng M", 18, 1_140_000, 899_000),
      v("2 cái Đen M", 20, 2_280_000, 1_539_000),
      v("2 cái Đen L", 18, 2_280_000, 1_539_000),
      v("2 cái Trắng S", 16, 2_280_000, 1_539_000),
      v("2 cái Trắng M", 18, 2_280_000, 1_539_000),
    ],
  },
  {
    id: "53257148170",
    sku: "C2CSB560",
    name: "Combo 02 Bó gối Pickleball ZenK Đen",
    createdAt: "13/03/2026",
    sold: 102,
    cost: 420_000,
    variants: [
      v("Size S", 30, 1_140_000, 899_000),
      v("Size M", 42, 1_140_000, 899_000),
      v("Size L", 35, 2_280_000, 1_539_000),
      v("Size XL", 25, 2_280_000, 1_539_000),
    ],
  },
  {
    id: "53257148171",
    sku: "C2CSB561",
    name: "Combo 02 Bó gối nữ Mizuno ZenK trắng",
    createdAt: "13/03/2026",
    sold: 23,
    cost: 470_000,
    variants: [v("Size S", 17, 2_280_000, 1_539_000)],
  },
  {
    id: "41122009871",
    sku: "SC-TAT01",
    name: "Tất thể thao chống trượt Mizuno",
    createdAt: "20/10/2026",
    sold: 21,
    cost: 22_000,
    variants: [v("Trắng", 60, 50_000, 35_000), v("Đen", 41, 50_000, 35_000)],
  },
  {
    id: "41122009872",
    sku: "SC-BAN02",
    name: "Băng chặn mồ hôi cổ tay",
    createdAt: "02/09/2026",
    sold: 0,
    cost: 15_000,
    variants: [v("Đen", 0, 45_000, 39_000)],
  },
];

/** Giá vốn theo tên sản phẩm (dùng cho Lãi lỗ). */
export const COST_BY_NAME: Record<string, number> = Object.fromEntries(CATALOG.map((p) => [p.name, p.cost]));
