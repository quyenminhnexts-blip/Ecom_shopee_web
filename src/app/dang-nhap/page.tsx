import { Suspense } from "react";
import { authState } from "@/lib/auth";

export const metadata = { title: "Đăng nhập — WellNex" };

export default function Page({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  return (
    <div className="app" style={{ maxWidth: 420, paddingTop: 80 }}>
      <div className="brand" style={{ fontSize: 28, marginBottom: 18 }}>
        Well<b>Nex</b>
      </div>
      <Suspense fallback={<div className="card mut">Đang tải…</div>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  const { loi } = await searchParams;
  const locked = authState() !== "ready";
  return (
    <form className="card" method="post" action="/api/dang-nhap">
      <h1 style={{ fontSize: 20, marginTop: 0 }}>Đăng nhập</h1>
      {locked ? (
        <p className="sm">
          Trang này đang khoá vì chưa cài mật khẩu. Chủ shop cần đặt hai biến <b>APP_PASSWORD</b> và <b>AUTH_SECRET</b> trong phần cài đặt nơi chạy app.
        </p>
      ) : (
        <>
          <label>
            <div className="sm">
              <b>Mật khẩu</b>
            </div>
            <input className="inp" style={{ width: "100%" }} type="password" name="matkhau" autoComplete="current-password" autoFocus required />
          </label>
          {loi === "sai" && (
            <p className="sm" role="alert">
              <span className="tag t-bad">Sai mật khẩu</span>
            </p>
          )}
          <div className="actions" style={{ marginTop: 12 }}>
            <button className="btn p" type="submit">
              Vào WellNex
            </button>
          </div>
        </>
      )}
    </form>
  );
}
