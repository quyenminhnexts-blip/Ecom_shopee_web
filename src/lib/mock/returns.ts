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
  { id: "r1", orderSn: "261130MMEAAQR9", product: "Combo 02 Bó gối Pickleball ZenK Đen · M", reason: "Khách trả hàng", sentDaysAgo: 3, value: 1_240_000, status: "dang-ve" },
  { id: "r2", orderSn: "261118PQ7ZK2LD", product: "Bó đầu gối Mizuno ZenK thoáng khí · L", reason: "Giao không thành công", sentDaysAgo: 12, value: 430_000, status: "dang-ve" },
  { id: "r3", orderSn: "261127KQ2BC7XA", product: "Đai bảo vệ xương bánh chè Mizuno JointStrap", reason: "Giao không thành công", sentDaysAgo: 6, value: 455_000, status: "cho-kiem", claimDaysLeft: 2 },
  { id: "r4", orderSn: "261125HH3MN8QW", product: "Combo 02 Bó gối nữ Mizuno ZenK trắng · S", reason: "Khách trả hàng", sentDaysAgo: 8, value: 1_550_000, status: "cho-kiem", claimDaysLeft: 5 },
  { id: "r5", orderSn: "261124ZT6VB1RP", product: "Bó đầu gối Mizuno ZenK thoáng khí · M", reason: "Huỷ khi đang giao", sentDaysAgo: 9, value: 430_000, status: "cho-kiem", claimDaysLeft: 6 },
  { id: "r6", orderSn: "261122TT9XZ1LM", product: "Bó đầu gối Mizuno ZenK thoáng khí · S", reason: "Huỷ khi đang giao", sentDaysAgo: 14, value: 430_000, status: "da-nhan" },
  { id: "r7", orderSn: "261119YY4KD0PE", product: "Đai bảo vệ xương bánh chè Mizuno JointStrap", reason: "Khách trả hàng", sentDaysAgo: 17, value: 455_000, status: "co-van-de" },
  { id: "r8", orderSn: "261115QA2WS3ED", product: "Combo 02 Bó gối Pickleball ZenK Đen · L", reason: "Giao không thành công", sentDaysAgo: 21, value: 1_240_000, status: "da-nhan" },
];
