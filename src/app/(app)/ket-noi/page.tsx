import { Suspense } from "react";
import { connection } from "next/server";
import { loadSecretKey } from "@/lib/shopee-login/secret-box";
import { getLoginView, toView } from "@/lib/shopee-login/store";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { ShopeeLoginPanel } from "./shopee-login-panel";

export const metadata = { title: "Kết nối shop — WellNex" };

export default function KetNoiPage() {
  return (
    <>
      <div className="top">
        <div>
          <h1>Kết nối shop</h1>
          <div className="mut sm">Nhập tài khoản Kênh Người Bán Shopee một lần. Robot của WellNex đăng nhập thay anh và lấy số về bảng Tổng quan.</div>
        </div>
      </div>
      <Suspense fallback={<div className="card mut">Đang kiểm tra kết nối…</div>}>
        <Panel />
      </Suspense>
    </>
  );
}

async function Panel() {
  await connection();
  const db = getSupabaseAdmin();
  let key: Buffer | null = null;
  try {
    key = loadSecretKey();
  } catch (e) {
    console.error(e);
  }
  const live = !!db && !!key;
  let view = toView(null);
  if (live) {
    try {
      view = await getLoginView(db);
    } catch (e) {
      console.error("Không đọc được trạng thái kết nối Shopee:", e);
    }
  }
  return (
    <div data-island="shopee-login" data-props={JSON.stringify({ initial: view, live })}>
      <ShopeeLoginPanel initial={view} live={live} />
    </div>
  );
}
