import { Suspense } from "react";
import { io } from "next/cache";
import { getShopDataSource } from "@/lib/shopee";
import { loadAutoAdsData } from "@/lib/auto-ads-data";
import { AutoAds } from "./auto-ads";

export const metadata = { title: "Quảng cáo tự động — ShopOps" };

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
            Hệ thống chỉ chỉnh ngân sách và ROAS của chiến dịch đang chạy, không tự bật hay tắt chiến dịch. Shopee giới hạn số lần thao tác mỗi ngày trên
            từng sản phẩm quảng cáo, nên hệ thống đếm số lần đã chỉnh.
          </div>
        </div>
      </div>
      <Suspense fallback={<p className="mut">Đang tải…</p>}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  await io();
  const { campaigns, roas30 } = await loadAutoAdsData(getShopDataSource(), new Date());
  return (
    <div data-island="auto-ads">
      <AutoAds campaigns={campaigns} roas30={roas30} />
    </div>
  );
}
