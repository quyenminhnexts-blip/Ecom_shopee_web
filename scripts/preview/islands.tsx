/**
 * Phần bấm được của bản dùng thử: gắn lại đúng các component thật của app
 * (hàng hoàn, quảng cáo tự động, flash sale) vào trang tĩnh, với dữ liệu mẫu.
 */
import { createRoot } from "react-dom/client";
import { ReturnsBoard } from "@/app/(app)/hang-hoan/returns-board";
import { ProfitPanel } from "@/app/(app)/phan-tich/profit-panel";
import { Bell } from "@/components/bell";
import { NOTICES } from "@/lib/mock/notifications";
import { GoalsApp } from "@/app/(app)/muc-tieu/goals-app";
import { AutoAds } from "@/app/(app)/quang-cao-tu-dong/auto-ads";
import { FlashSaleApp } from "@/app/(app)/flash-sale/flash-sale-app";
import { ShopeeLoginPanel } from "@/app/(app)/ket-noi/shopee-login-panel";
import { MOCK_RETURNS } from "@/lib/mock/returns";
import { CATALOG } from "@/lib/mock/catalog";
import { flashSaleProps } from "@/lib/flash-sale";
import { loadAutoAdsData } from "@/lib/auto-ads-data";
import { MockShopDataSource } from "@/lib/shopee/mock-source";
import { addDays, vnDateKey } from "@/lib/time";

async function mount() {
  const now = new Date();
  const ads = await loadAutoAdsData(new MockShopDataSource(() => now), now);
  const islands: Record<string, (el: HTMLElement) => React.ReactNode> = {
    bell: () => <Bell notices={NOTICES} />,
    profit: (el) => <ProfitPanel {...JSON.parse(el.dataset.props ?? "{}")} />,
    goals: (el) => <GoalsApp {...JSON.parse(el.dataset.props ?? "{}")} />,
    returns: () => <ReturnsBoard initial={MOCK_RETURNS} />,
    "auto-ads": () => <AutoAds campaigns={ads.campaigns} roas30={ads.roas30} log={ads.log} target={ads.target} />,
    // Bản dùng thử luôn ở chế độ giả lập robot.
    "shopee-login": (el) => <ShopeeLoginPanel initial={JSON.parse(el.dataset.props ?? "{}").initial} live={false} />,
    "flash-sale": () => {
      const p = flashSaleProps(CATALOG, vnDateKey(now), addDays);
      return <FlashSaleApp catalog={p.catalog} days={p.days} initial={p.initial} />;
    },
  };
  document.querySelectorAll<HTMLElement>("[data-island]").forEach((el) => {
    const make = islands[el.dataset.island ?? ""];
    if (!make) return;
    el.replaceChildren();
    createRoot(el).render(make(el));
  });
}

mount();
