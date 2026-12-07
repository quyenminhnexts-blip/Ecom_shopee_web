import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { getShopDataSource } from "@/lib/shopee";
import { loadAutoAdsData } from "@/lib/auto-ads-data";
import { AutoAds } from "./auto-ads";

export const metadata = { title: "Quảng cáo tự động — WellNex" };

export default function Page() {
  return (
    <>
      <div className="note">
        Màn này mới là giao diện để duyệt, <b>chưa chỉnh quảng cáo thật</b>. Bản đầu chỉ đọc số; phần tự động làm sau khi xác minh API quảng cáo của Shopee
        cho phép sửa ngân sách và ROAS.
      </div>
      <div className="top">
        <div>
          <h1>Quảng cáo tự động</h1>
          <div className="mut sm">
            Hệ thống chỉ điều chỉnh ngân sách và ROAS của chiến dịch đang chạy, không tự bật hay tắt chiến dịch. Chiến dịch nào bị chỉnh ngoài WellNex thì
            hệ thống báo cho bạn, tạm ngừng điều chỉnh chiến dịch đó 1 tiếng rồi tự điều chỉnh tiếp.
          </div>
        </div>
      </div>
      <div className="note">
        ROAS mục tiêu của từng sản phẩm được tính từ mục tiêu tháng và giá vốn bạn nhập ở <Link href="/muc-tieu">Mục tiêu & giá vốn</Link>. Hệ thống không
        bao giờ hạ ROAS dưới mức sàn của chế độ bạn chọn (Giữ lãi, Tăng trưởng, Xả hàng).
      </div>
      <Suspense fallback={<p className="mut">Đang tải…</p>}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  await io();
  const d = await loadAutoAdsData(getShopDataSource(), new Date());
  return (
    <div data-island="auto-ads">
      <AutoAds campaigns={d.campaigns} roas30={d.roas30} log={d.log} target={d.target} />
    </div>
  );
}
