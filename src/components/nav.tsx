import { getShopDataSource } from "@/lib/shopee";
import { NOTICES } from "@/lib/mock/notifications";
import { NavLinks } from "./nav-links";
import { TopBar } from "./topbar";

/** Thanh menu ngang ở trên: tên app, các màn hình, shop đang xem, giờ cập nhật và chuông. */
export async function Nav() {
  const shop = await getShopDataSource().getShopInfo().catch(() => null);
  const live = shop?.source === "shopee";
  // Số việc đang chờ trên từng mục menu: đếm từ thông báo "Gấp" trỏ tới mục đó.
  const badges: Record<string, number> = {};
  for (const n of NOTICES) if (n.level === "Gấp") badges[n.href] = (badges[n.href] ?? 0) + 1;
  return (
    <nav className="nav" aria-label="Menu chính">
      <div className="brand">
        Well<b>Nex</b>
      </div>
      <NavLinks badges={badges} />
      <div className="navright">
        <div className="shopbox">
          <span className="av">{(shop?.name ?? "?").charAt(0)}</span>
          <div>
            <b title={shop?.name}>{shop?.name.split(" — ")[0].split(" - ")[0] ?? "Chưa kết nối"}</b>
            <span className="mut">
              <span className={live ? "dot live" : "dot"} />
              {live ? "Đã nối Shopee" : "Dữ liệu mẫu"}
            </span>
          </div>
        </div>
        <TopBar />
        {process.env.APP_PASSWORD && (
          <form method="post" action="/api/dang-xuat">
            <button className="btn" type="submit">
              Đăng xuất
            </button>
          </form>
        )}
      </div>
    </nav>
  );
}
