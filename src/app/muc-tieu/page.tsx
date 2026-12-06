import { Suspense } from "react";
import { io } from "next/cache";
import { getShopDataSource } from "@/lib/shopee";
import { loadGoalsData } from "@/lib/goals-data";
import { GoalsApp } from "./goals-app";

export const metadata = { title: "Mục tiêu & giá vốn — ShopOps" };

export default function Page() {
  return (
    <>
      <div className="top">
        <div>
          <h1>Mục tiêu & giá vốn</h1>
          <div className="mut sm">
            Bạn đặt mục tiêu tháng và giá vốn. Hệ thống tính ra ROAS mục tiêu của từng sản phẩm để quảng cáo tự động chạy theo lãi thật, không theo cảm tính.
          </div>
        </div>
      </div>
      <Suspense fallback={<p className="mut">Đang tải…</p>}>
        <Goals />
      </Suspense>
    </>
  );
}

async function Goals() {
  await io();
  const data = await loadGoalsData(getShopDataSource(), new Date());
  return (
    <div data-island="goals" data-props={JSON.stringify({ data })}>
      <GoalsApp data={data} />
    </div>
  );
}
