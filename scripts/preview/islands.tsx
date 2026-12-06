/**
 * Phần bấm được của bản dùng thử: gắn lại đúng các component thật của app
 * (hàng hoàn, quảng cáo tự động, flash sale) vào trang tĩnh, với dữ liệu mẫu.
 */
import { createRoot } from "react-dom/client";
import { ReturnsBoard } from "@/app/hang-hoan/returns-board";
import { AutoAds } from "@/app/quang-cao-tu-dong/auto-ads";
import { FlashSaleWizard } from "@/app/flash-sale/wizard";
import { MOCK_RETURNS } from "@/lib/mock/returns";
import { fsProducts } from "@/lib/mock/flash-sale";
import { loadAutoAdsData } from "@/lib/auto-ads-data";
import { MockShopDataSource } from "@/lib/shopee/mock-source";
import { addDays, formatDayMonth, vnDateKey } from "@/lib/time";

async function mount() {
  const now = new Date();
  const ads = await loadAutoAdsData(new MockShopDataSource(() => now), now);
  const islands: Record<string, () => React.ReactNode> = {
    returns: () => <ReturnsBoard initial={MOCK_RETURNS} />,
    "auto-ads": () => <AutoAds campaigns={ads.campaigns} roas30={ads.roas30} />,
    "flash-sale": () => <FlashSaleWizard products={fsProducts()} dayLabel={`Ngày mai ${formatDayMonth(addDays(vnDateKey(now), 1))}`} />,
  };
  document.querySelectorAll<HTMLElement>("[data-island]").forEach((el) => {
    const make = islands[el.dataset.island ?? ""];
    if (!make) return;
    el.replaceChildren();
    createRoot(el).render(make());
  });
}

mount();
