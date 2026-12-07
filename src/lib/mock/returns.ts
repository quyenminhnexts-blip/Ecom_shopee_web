/**
 * Hàng hoàn mẫu. Khi nối Shopee sẽ lấy từ API trả hàng (returns) và đơn giao không thành công.
 */
export type ReturnStatus = "dang-ve" | "cho-kiem" | "da-nhan" | "co-van-de";

export interface ReturnParcel {
  id: string;
  orderSn: string;
  product: string;
  reason: "Khách trả hàng" | "Giao không thành công" | "Huỷ khi đang giao";
  /** Số ngày kể từ lúc kiện được gửi trả. */
  sentDaysAgo: number;
  value: number;
  status: ReturnStatus;
  /** Số ngày còn lại để khiếu nại với Shopee (chỉ với kiện đã về). */
  claimDaysLeft?: number;
}

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  "dang-ve": "Đang về",
  "cho-kiem": "Đã về kho · chờ kiểm",
  "da-nhan": "Đã nhận đủ",
  "co-van-de": "Có vấn đề",
};

export const MOCK_RETURNS: ReturnParcel[] = [
  { id: "r1", orderSn: "261130MMEAAQR9", product: "Bộ chăn ga gối Tencel lụa 4 món Landtex · 1m8 x 2m", reason: "Khách trả hàng", sentDaysAgo: 3, value: 1_240_000, status: "dang-ve" },
  { id: "r2", orderSn: "261118PQ7ZK2LD", product: "Ga chun chống thấm cotton Landtex · 1m6 Xám", reason: "Giao không thành công", sentDaysAgo: 12, value: 539_000, status: "dang-ve" },
  { id: "r3", orderSn: "261127KQ2BC7XA", product: "Ruột gối cao su non Landtex", reason: "Giao không thành công", sentDaysAgo: 6, value: 528_000, status: "cho-kiem", claimDaysLeft: 2 },
  { id: "r4", orderSn: "261125HH3MN8QW", product: "Chăn lông vũ nhân tạo 4 mùa Landtex · 2m x 2m2", reason: "Khách trả hàng", sentDaysAgo: 8, value: 1_550_000, status: "cho-kiem", claimDaysLeft: 5 },
  { id: "r5", orderSn: "261124ZT6VB1RP", product: "Ga chun chống thấm cotton Landtex · 1m8 Trắng", reason: "Huỷ khi đang giao", sentDaysAgo: 9, value: 539_000, status: "cho-kiem", claimDaysLeft: 6 },
  { id: "r6", orderSn: "261122TT9XZ1LM", product: "Ga chun chống thấm cotton Landtex · 1m2 Trắng", reason: "Huỷ khi đang giao", sentDaysAgo: 14, value: 539_000, status: "da-nhan" },
  { id: "r7", orderSn: "261119YY4KD0PE", product: "Ruột gối cao su non Landtex", reason: "Khách trả hàng", sentDaysAgo: 17, value: 528_000, status: "co-van-de" },
  { id: "r8", orderSn: "261115QA2WS3ED", product: "Bộ chăn ga gối Tencel lụa 4 món Landtex · 2m x 2m2", reason: "Giao không thành công", sentDaysAgo: 21, value: 1_240_000, status: "da-nhan" },
];
