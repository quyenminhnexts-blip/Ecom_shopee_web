import { Suspense } from "react";
import { io } from "next/cache";
import { CATALOG } from "@/lib/mock/catalog";
import { flashSaleProps } from "@/lib/flash-sale";
import { addDays, vnDateKey } from "@/lib/time";
import { FlashSaleApp } from "./flash-sale-app";

export const metadata = { title: "Flash Sale — ShopOps" };

export default function Page() {
  return (
    <>
      <div className="note">Màn này đang dùng dữ liệu mẫu, bấm thử thoải mái: chưa gửi gì lên Shopee.</div>
      <Suspense fallback={<p className="mut">Đang tải…</p>}>
        <App />
      </Suspense>
    </>
  );
}

async function App() {
  await io();
  const p = flashSaleProps(CATALOG, vnDateKey(new Date()), addDays);
  return (
    <div data-island="flash-sale">
      <FlashSaleApp catalog={p.catalog} days={p.days} initial={p.initial} />
    </div>
  );
}
