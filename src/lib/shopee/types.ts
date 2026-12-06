/**
 * Kiểu dữ liệu chung của ShopOps.
 *
 * Mọi nguồn dữ liệu (dữ liệu mẫu, Shopee Open Platform, sau này TikTok Shop)
 * đều phải trả về đúng các kiểu này. Nhờ vậy giao diện và phần tính toán
 * không cần biết số liệu đến từ đâu.
 *
 * Tiền tệ: đồng (VND), số nguyên.
 */

/** Trạng thái đơn, theo tên trạng thái của Shopee Open Platform. */
export type OrderStatus =
  | "UNPAID"
  | "READY_TO_SHIP"
  | "PROCESSED"
  | "SHIPPED"
  | "TO_CONFIRM_RECEIVE"
  | "COMPLETED"
  | "IN_CANCEL"
  | "CANCELLED"
  | "TO_RETURN";

export interface OrderItem {
  name: string;
  quantity: number;
  /** Đơn giá sau giảm (đồng). */
  price: number;
}

export interface Order {
  orderSn: string;
  createdAt: Date;
  status: OrderStatus;
  /** Giá trị đơn (GMV) theo đồng. */
  totalAmount: number;
  /** Đơn đã có yêu cầu trả hàng/hoàn tiền được chấp nhận. */
  returned: boolean;
  items: OrderItem[];
  /** Lý do huỷ Shopee ghi (chỉ có ở đơn huỷ). */
  cancelReason?: string;
  /** Tỉnh/thành người nhận. */
  province?: string;
  /** Mã người mua (để tính khách quay lại). */
  buyerId?: string;
  /** Kênh ra đơn. */
  channel?: "Thẻ sản phẩm" | "Quảng cáo" | "Tiếp thị liên kết" | "Live" | "Video";
}

/** Hiệu quả một chiến dịch quảng cáo trong một ngày. */
export interface AdDailyPerformance {
  campaignId: string;
  campaignName: string;
  /** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
  date: string;
  impressions: number;
  clicks: number;
  /** Chi phí quảng cáo (đồng). */
  expense: number;
  /** Doanh số do quảng cáo mang lại theo cách Shopee tính (đồng). */
  gmv: number;
  orders: number;
  /** Ngân sách ngày; null = không giới hạn. */
  dailyBudget: number | null;
}

export interface ShopInfo {
  shopId: string;
  name: string;
  /** "mock" = dữ liệu mẫu, "shopee" = số thật từ Shopee. */
  source: "mock" | "shopee";
}

/** Khoảng thời gian [from, to) tính bằng mốc thời gian thật. */
export interface TimeRange {
  from: Date;
  to: Date;
}

/**
 * Giao diện mà mọi nguồn dữ liệu shop phải có.
 * Thêm TikTok Shop sau này = viết thêm một lớp làm đúng giao diện này.
 */
export interface ShopDataSource {
  getShopInfo(): Promise<ShopInfo>;
  getOrders(range: TimeRange): Promise<Order[]>;
  getAdDailyPerformance(range: TimeRange): Promise<AdDailyPerformance[]>;
}
