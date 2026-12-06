import { Suspense } from "react";
import { io } from "next/cache";
import { fsProducts } from "@/lib/mock/flash-sale";
import { addDays, formatDayMonth, vnDateKey } from "@/lib/time";
import { FlashSaleWizard } from "./wizard";

export const metadata = { title: "Flash Sale — ShopOps" };



export default function Page() {
  return (
    <>
      <div className="note">Màn này đang dùng dữ liệu mẫu, bấm thử thoải mái: chưa gửi gì lên Shopee.</div>
      <div className="top">
        <div>
          <h1>Shopee Flash Sale</h1>
          <div className="mut sm">Tạo cho nhiều khung giờ một lần</div>
        </div>
      </div>
      <Suspense fallback={<p className="mut">Đang tải…</p>}>
        <Wizard />
      </Suspense>
      <div className="card">
        <h2>Sắp diễn ra</h2>
        <div className="rows">
          <div>
            <span>
              <b className="num">Hôm nay · 21:00–00:00</b>
              <div className="sm mut">4 sản phẩm · giảm 15%</div>
            </span>
            <span className="tag t-ok">4/4 đặt đúng giá</span>
          </div>
          <div>
            <span>
              <b className="num">Hôm nay · 19:00–21:00</b>
              <div className="sm mut">3 sản phẩm · giảm 12%</div>
            </span>
            <span className="tag t-warn">2/3 đặt đúng giá</span>
          </div>
        </div>
      </div>
    </>
  );
}

async function Wizard() {
  await io();
  const tomorrow = addDays(vnDateKey(new Date()), 1);
  return (
    <div data-island="flash-sale">
      <FlashSaleWizard
        dayLabel={`Ngày mai ${formatDayMonth(tomorrow)}`}
        products={fsProducts()}
      />
    </div>
  );
}
