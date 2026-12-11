import { Suspense } from "react";
import { io } from "next/cache";
import { LoadError } from "@/components/load-error";
import { getShopDataSource } from "@/lib/shopee";
import { toParcels } from "@/lib/returns";
import { parseRange, toTimeRange } from "@/lib/range";
import { ReturnsBoard } from "./returns-board";

export const metadata = { title: "Hàng hoàn — WellNex" };

export default function HangHoanPage() {
  return (
    <Suspense fallback={<p className="mut">Đang tải hàng hoàn…</p>}>
      <HangHoan />
    </Suspense>
  );
}

async function HangHoan() {
  await io();
  const now = new Date();
  const range = parseRange({ k: "30-ngay" }, now);
  let source, returns;
  try {
    source = getShopDataSource();
    const t = toTimeRange(range.fromKey, range.toKey);
    returns = await source.getReturns(t);
  } catch (e) {
    return <LoadError error={e} />;
  }
  const isMock = (await source.getShopInfo()).source === "mock";
  return (
    <>
      {isMock && <div className="note">Màn này đang dùng dữ liệu mẫu. Bấm thử: lọc, tick kiện, xác nhận. Thay đổi chưa được lưu.</div>}
      <div className="top">
        <div>
          <h1>Hàng hoàn</h1>
          <div className="mut sm">Yêu cầu trả hàng, hoàn tiền của khách trong 30 ngày gần nhất{isMock ? "" : " · lấy trực tiếp từ Shopee"}</div>
        </div>
      </div>
      {/* data-island: chỗ gắn phần bấm được trong bản dùng thử (scripts/preview) */}
      <div data-island="returns">
        <ReturnsBoard initial={toParcels(returns, now)} />
      </div>
    </>
  );
}
