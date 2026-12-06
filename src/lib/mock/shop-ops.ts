/**
 * Số vận hành shop mẫu: việc cần làm, hiệu quả hoạt động, lượt truy cập, nhật ký tự động.
 * Khi nối Shopee: lấy từ API đơn hàng (trạng thái), sản phẩm (hết hàng, bị khoá)
 * và account_health (hiệu quả hoạt động).
 */

export const TODO_LIST: { label: string; value: number; hot?: boolean }[] = [
  { label: "Chờ lấy hàng", value: 4, hot: true },
  { label: "Đã xử lý", value: 2 },
  { label: "Đơn sắp trễ hạn giao", value: 0 },
  { label: "Đơn hoả tốc chờ giao", value: 0 },
  { label: "Đơn huỷ", value: 0 },
  { label: "Trả hàng/Hoàn tiền chờ xử lý", value: 1, hot: true },
  { label: "Sản phẩm bị tạm khoá", value: 0 },
  { label: "Sản phẩm hết hàng", value: 1, hot: true },
];

export const SHOP_PERFORMANCE: { label: string; value: string; target: string; ok: boolean }[] = [
  { label: "Tỷ lệ giao hàng trễ", value: "0%", target: "< 10%", ok: true },
  { label: "Tỷ lệ đơn không thành công", value: "5,88%", target: "< 10%", ok: true },
  { label: "Thời gian chuẩn bị hàng", value: "0,71 ngày", target: "< 1,5 ngày", ok: true },
  { label: "Tỷ lệ phản hồi chat", value: "100%", target: "≥ 80%", ok: true },
  { label: "Hàng đặt trước", value: "0%", target: "≤ 10%", ok: true },
  { label: "Đánh giá shop", value: "4,85", target: "≥ 4", ok: true },
  { label: "Sản phẩm bị khoá/xoá", value: "0", target: "0", ok: true },
];

export type LogSource = "Hệ thống tự động" | "Yêu cầu của bạn" | "Đội ngũ hỗ trợ" | "Ngoài ShopOps";

export interface AutoLog {
  time: string;
  action: "Tăng ngân sách" | "Đổi ROAS mục tiêu" | "Về ngân sách khởi điểm" | "Tạm ngừng chỉnh" | "Đổi cài đặt";
  detail: string;
  source: LogSource;
}

export const TODAY_LOG: AutoLog[] = [
  { time: "19:46", action: "Tăng ngân sách", detail: "Tự động chọn sản phẩm (cấp shop): ngân sách 600.000đ → 720.000đ", source: "Hệ thống tự động" },
  { time: "18:22", action: "Tăng ngân sách", detail: "Tự động chọn sản phẩm (cấp shop): ngân sách 500.000đ → 600.000đ", source: "Hệ thống tự động" },
  { time: "16:05", action: "Đổi ROAS mục tiêu", detail: "Đai bánh chè Mizuno JointStrap – Tăng tốc: ROAS mục tiêu 8 → 9,3 (giờ bán kém)", source: "Hệ thống tự động" },
  { time: "15:14", action: "Đổi ROAS mục tiêu", detail: "Combo bó gối Pickleball – Tìm kiếm: ROAS mục tiêu 10,6 → 9,9", source: "Hệ thống tự động" },
  { time: "13:40", action: "Tạm ngừng chỉnh", detail: "Combo bó gối Pickleball – Tìm kiếm: ngân sách bị sửa trên Shopee, tạm ngừng chỉnh 1 tiếng", source: "Ngoài ShopOps" },
  { time: "11:02", action: "Đổi ROAS mục tiêu", detail: "Đai bánh chè Mizuno JointStrap – Tăng tốc: ROAS mục tiêu 11,4 → 10,6", source: "Hệ thống tự động" },
  { time: "09:15", action: "Đổi cài đặt", detail: "ROAS mục tiêu cả shop 7 → 8", source: "Yêu cầu của bạn" },
  { time: "02:19", action: "Đổi ROAS mục tiêu", detail: "Tự động chọn sản phẩm (cấp shop): ROAS mục tiêu 13,5 → 16 (giảm chi tiêu ban đêm)", source: "Hệ thống tự động" },
  { time: "00:00", action: "Về ngân sách khởi điểm", detail: "3 chiến dịch về ngân sách khởi điểm", source: "Hệ thống tự động" },
];

/** ROAS mục tiêu đang áp cho từng chiến dịch và số lần hệ thống đã chỉnh hôm nay. */
export const CAMPAIGN_AUTO: Record<string, { target: number; adjustments: number; on: boolean }> = {
  "c-1001": { target: 9.3, adjustments: 3, on: true },
  "c-1002": { target: 16, adjustments: 5, on: true },
  "c-1003": { target: 9.9, adjustments: 1, on: false },
};

export const SHOP_ROAS_TARGET = 8;

/** Lượt truy cập shop mẫu theo ngày (để tính tỷ lệ chuyển đổi). */
export function visitsForDay(dateKey: string): number {
  let h = 0;
  for (const c of dateKey) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 110 + (h % 70);
}

export const TRAFFIC_SOURCES: [string, number][] = [
  ["Tìm kiếm trên Shopee", 41],
  ["Quảng cáo Shopee", 27],
  ["Trang chủ, gợi ý", 14],
  ["Tiếp thị liên kết", 9],
  ["Video, Live", 6],
  ["Bên ngoài Shopee", 3],
];
