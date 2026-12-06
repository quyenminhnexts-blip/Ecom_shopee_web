import { getShopDataSource } from "@/lib/shopee";
import { NavLinks } from "./nav-links";

/** Menu trái: tên shop, trạng thái kết nối và các màn hình. */
export async function Nav() {
  const shop = await getShopDataSource().getShopInfo().catch(() => null);
  const live = shop?.source === "shopee";
  return (
    <nav className="nav" aria-label="Menu chính">
      <div className="brand">
        Shop<b>Ops</b>
      </div>
      <div className="shopbox">
        <span className="av">{(shop?.name ?? "?").charAt(0)}</span>
        <div>
          <b className="sm">{shop?.name.split(" — ")[0] ?? "Chưa kết nối"}</b>
          <div className="sm mut">
            <span className={live ? "dot live" : "dot"} />
            {live ? "Đã nối Shopee" : "Dữ liệu mẫu"}
          </div>
        </div>
      </div>
      <NavLinks />
    </nav>
  );
}
