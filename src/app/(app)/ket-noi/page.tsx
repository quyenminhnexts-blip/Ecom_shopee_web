import { Suspense } from "react";
import { connection } from "next/server";

export const metadata = { title: "Kết nối shop — WellNex" };

export default function KetNoiPage({ searchParams }: { searchParams: Promise<{ ok?: string; loi?: string }> }) {
  return (
    <>
      <div className="top">
        <div>
          <h1>Kết nối shop</h1>
          <div className="mut sm">Lấy số liệu qua Shopee Open Platform: app chính thức, chủ shop bấm uỷ quyền, không cần đưa mật khẩu.</div>
        </div>
      </div>
      <Suspense fallback={null}>
        <Result searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<div className="card mut">Đang kiểm tra cấu hình…</div>}>
        <Status />
      </Suspense>
      <div className="card">
        <h2>Các bước</h2>
        <ol className="steps">
          <li>
            <div>
              <b>Đăng ký nhà phát triển tại open.shopee.com</b>
              <div className="sm mut">Chờ Shopee duyệt tư cách nhà phát triển.</div>
            </div>
          </li>
          <li>
            <div>
              <b>Tạo app dùng nội bộ cho shop của mình</b>
              <div className="sm mut">Nhận Partner ID, Partner Key; xin quyền nhóm API quảng cáo (Ads).</div>
            </div>
          </li>
          <li>
            <div>
              <b>Uỷ quyền shop</b>
              <div className="sm mut">Chủ shop đăng nhập, đồng ý; app nhận access token và refresh token.</div>
            </div>
          </li>
          <li>
            <div>
              <b>Bật đồng bộ</b>
              <div className="sm mut">Máy chủ kéo số 15–30 phút một lần, đối soát mỗi đêm lúc 1h, lưu vào Supabase.</div>
            </div>
          </li>
        </ol>
      </div>
    </>
  );
}

async function Status() {
  await connection();
  const mode = process.env.SHOPEE_MODE ?? "mock";
  const hasKeys = !!(process.env.SHOPEE_PARTNER_ID && process.env.SHOPEE_PARTNER_KEY);
  const hasDb = !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const rows: [string, string, boolean][] = [
    ["Nguồn dữ liệu", mode === "mock" ? "Dữ liệu mẫu" : mode === "sandbox" ? "Shopee sandbox (thử nghiệm)" : "Shopee thật", mode !== "mock"],
    ["Partner ID / Key", hasKeys ? "Đã có" : "Chưa có", hasKeys],
    ["Cơ sở dữ liệu Supabase", hasDb ? "Đã cấu hình" : "Chưa cấu hình", hasDb],
  ];
  return (
    <div className="card">
      <h2>Tình trạng</h2>
      <div className="rows">
        {rows.map(([k, v, ok]) => (
          <div key={k}>
            <span>{k}</span>
            <span className={ok ? "tag t-ok" : "tag t-warn"}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

async function Result({ searchParams }: { searchParams: Promise<{ ok?: string; loi?: string }> }) {
  const q = await searchParams;
  return (
    <>
      {q.ok && <div className="card"><span className="tag t-ok">Đã uỷ quyền thành công</span> WellNex đã nhận quyền đọc số liệu shop.</div>}
      {q.loi && <div className="card"><span className="tag t-warn">Chưa uỷ quyền được</span> Kiểm tra Partner ID/Key và Supabase rồi bấm uỷ quyền lại.</div>}
    </>
  );
}
