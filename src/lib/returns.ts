import type { ReturnParcel, ReturnStatus } from "./mock/returns";
import type { ReturnRequest } from "./shopee/types";

/** Đổi yêu cầu trả hàng của Shopee sang dòng hiển thị ở màn Hàng hoàn. Yêu cầu khách đã huỷ thì bỏ. */
export function toParcels(returns: ReturnRequest[], now: Date): ReturnParcel[] {
  const status = (s: ReturnRequest["status"]): ReturnStatus | null => {
    if (s === "CANCELLED") return null;
    if (s === "CLOSED") return "da-nhan";
    if (s === "PROCESSING") return "cho-kiem"; // hàng đã về, chờ shop kiểm
    if (s === "JUDGING" || s === "SELLER_DISPUTE") return "co-van-de";
    return "dang-ve"; // chờ shop duyệt / đã duyệt, hàng đang trên đường về
  };
  const out: ReturnParcel[] = [];
  for (const r of returns) {
    const st = status(r.status);
    if (!st) continue;
    out.push({
      id: r.returnSn,
      orderSn: r.orderSn,
      product: r.productName,
      reason: r.reason,
      sentDaysAgo: Math.max(0, Math.floor((now.getTime() - r.createdAt.getTime()) / 86_400_000)),
      value: r.refundAmount,
      status: st,
    });
  }
  return out;
}
