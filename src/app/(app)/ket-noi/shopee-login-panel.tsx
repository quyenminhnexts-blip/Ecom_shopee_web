"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BUSY, STATUS_LABEL, statusTone, type LoginView } from "@/lib/shopee-login/status";

/**
 * Màn kết nối Shopee bằng tài khoản Kênh Người Bán.
 * - live = true: gọi /api/ket-noi-shopee thật.
 * - live = false (chưa cài Supabase/chìa khoá): bản dùng thử, giả lập robot để xem trước các bước.
 */
export function ShopeeLoginPanel({ initial, live }: { initial: LoginView; live: boolean }) {
  const [view, setView] = useState<LoginView>(initial);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [code, setCode] = useState("");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const call = useCallback(
    async (body?: object) => {
      setError(null);
      try {
        const res = await fetch("/api/ket-noi-shopee", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
        const r = (await res.json()) as { ok: boolean; view?: LoginView; error?: string };
        if (r.view) setView(r.view);
        if (!r.ok) setError(r.error ?? "Lỗi không rõ");
        return r.ok;
      } catch {
        setError("Mất kết nối tới máy chủ WellNex. Thử lại sau ít phút.");
        return false;
      }
    },
    [],
  );

  // Robot đang làm việc thì cứ 3 giây xem lại tình trạng một lần.
  const waiting = BUSY.includes(view.status);
  useEffect(() => {
    if (!live || !waiting) return;
    const t = setInterval(() => void call(), 3000);
    return () => clearInterval(t);
  }, [live, waiting, call]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Bản dùng thử: giả lập robot. */
  const demo = (steps: [number, Partial<LoginView>][]) => {
    for (const [ms, patch] of steps) timers.current.push(setTimeout(() => setView((v) => ({ ...v, ...patch })), ms));
  };

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (live) {
      if (await call({ action: "luu", username, password })) setEditing(false);
    } else {
      setEditing(false);
      setView((v) => ({ ...v, status: "cho_robot", username: `${username.slice(0, 3)}•••${username.slice(-3)}`, note: null, robotOnline: true }));
      demo([[1200, { status: "dang_dang_nhap" }], [3000, { status: "cho_ma", otpHint: "SĐT ******789" }]]);
    }
    setPassword("");
    setBusy(false);
  };

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (live) await call({ action: "ma", code });
    else {
      setView((v) => ({ ...v, status: "da_nhap_ma" }));
      demo([[2000, { status: "da_ket_noi", shopName: "Landtex Official", lastSyncAt: new Date().toISOString(), otpHint: null }]]);
    }
    setCode("");
    setBusy(false);
  };

  const syncNow = async () => {
    setBusy(true);
    if (live) await call({ action: "lay-so" });
    else {
      setView((v) => ({ ...v, syncRequested: true }));
      demo([[2000, { syncRequested: false, lastSyncAt: new Date().toISOString() }]]);
    }
    setBusy(false);
  };

  const unlink = async () => {
    if (!window.confirm("Xoá tài khoản Shopee khỏi WellNex? Robot sẽ dừng lấy số.")) return;
    setBusy(true);
    if (live) await call({ action: "ngat" });
    else setView({ ...initial, status: "chua_ket_noi", username: null, shopName: null, lastSyncAt: null });
    setBusy(false);
  };

  const showForm = editing || view.status === "chua_ket_noi" || view.status === "mat_ket_noi";

  return (
    <>
      {!live && <div className="note">Bản xem thử: chưa cài cơ sở dữ liệu và chìa khoá khoá mã, nên robot ở đây là giả lập. Nhập gì cũng được, mã xác minh nhập 6 số bất kỳ.</div>}

      <div className="card">
        <div className="row" style={{ paddingTop: 0 }}>
          <div>
            <h2 style={{ margin: 0 }}>Shopee · Kênh Người Bán</h2>
            <div className="sm mut">
              {view.username ? `Tài khoản ${view.username}` : "Chưa nhập tài khoản"}
              {view.shopName ? ` · Shop ${view.shopName}` : ""}
            </div>
          </div>
          <span className={`tag ${statusTone(view.status)}`}>{STATUS_LABEL[view.status]}</span>
        </div>

        {view.status !== "chua_ket_noi" && (
          <div className="rows">
            <div>
              <span>Lần lấy số gần nhất</span>
              <span>{view.lastSyncAt ? new Date(view.lastSyncAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "Chưa có"}</span>
            </div>
            <div>
              <span>Robot</span>
              <span className={`tag ${view.robotOnline ? "t-ok" : "t-warn"}`}>{view.robotOnline ? "Đang chạy" : "Chưa thấy robot"}</span>
            </div>
          </div>
        )}

        {view.note && <p className="sm" style={{ color: "var(--bad)" }}>{view.note}</p>}
        {error && <p className="sm" style={{ color: "var(--bad)" }}>{error}</p>}

        {(view.status === "cho_robot" || view.status === "dang_dang_nhap" || view.status === "da_nhap_ma") && (
          <p className="sm mut">
            {view.status === "da_nhap_ma" ? "Robot đang điền mã vào Shopee…" : "Robot đang đăng nhập Shopee, thường mất dưới 1 phút…"}
            {!view.robotOnline && " Robot chưa chạy nên việc này sẽ chờ tới khi robot bật."}
          </p>
        )}

        {view.status === "cho_ma" && (
          <form onSubmit={sendCode} style={{ display: "grid", gap: 10, marginTop: 12 }}>
            <b>Shopee vừa gửi mã xác minh{view.otpHint ? ` tới ${view.otpHint}` : ""}</b>
            <span className="sm mut">Mở tin nhắn hoặc email từ Shopee, nhập mã vào đây trong vòng 10 phút. Không đưa mã này cho ai khác.</span>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input className="inp" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="Mã 6 số" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              <button className="btn p" disabled={busy || code.length < 4}>Gửi mã</button>
            </div>
          </form>
        )}

        {view.status === "cho_email" && (
          <p className="sm" style={{ marginTop: 12 }}>
            <b>Shopee cần anh xác nhận đăng nhập.</b> Mở email hoặc ứng dụng Shopee trên điện thoại, bấm <b>Xác nhận</b> cho lần đăng nhập mới. Robot sẽ tự đi tiếp khi anh xác nhận xong.
          </p>
        )}

        {view.status === "da_ket_noi" && !editing && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            <button className="btn p" onClick={syncNow} disabled={busy || view.syncRequested}>{view.syncRequested ? "Đang chờ robot lấy số…" : "Lấy số ngay"}</button>
            <button className="btn" onClick={() => setEditing(true)}>Đổi tài khoản</button>
            <button className="btn" onClick={unlink} disabled={busy}>Ngắt kết nối</button>
          </div>
        )}

        {showForm && (
          <form onSubmit={connect} style={{ display: "grid", gap: 12, marginTop: 14, maxWidth: 420 }}>
            <label style={{ display: "grid", gap: 4 }}>
              <span className="sm">Tên đăng nhập Kênh Người Bán (SĐT, email hoặc tên shop)</span>
              <input className="inp" style={{ width: "100%" }} autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} />
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              <span className="sm">Mật khẩu</span>
              <input className="inp" style={{ width: "100%" }} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <input type="checkbox" className="chk" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span className="sm">Tôi hiểu Shopee chưa xác nhận cho phép cách kết nối này. Có khả năng Shopee hỏi lại mã, bắt đổi mật khẩu hoặc khoá tạm tài khoản.</span>
            </label>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn p" disabled={busy || !agree}>{view.status === "mat_ket_noi" ? "Kết nối lại" : "Kết nối"}</button>
              {editing && <button type="button" className="btn" onClick={() => setEditing(false)}>Huỷ</button>}
            </div>
          </form>
        )}
      </div>

      <div className="card">
        <h2>Robot làm gì với tài khoản của anh</h2>
        <ol className="steps">
          <li>
            <div>
              <b>Khoá mã mật khẩu ngay khi bấm Kết nối</b>
              <div className="sm mut">Mật khẩu được khoá trước khi lưu. Màn hình này và người xem cơ sở dữ liệu đều không đọc được.</div>
            </div>
          </li>
          <li>
            <div>
              <b>Đăng nhập Shopee từ máy chủ ở Việt Nam</b>
              <div className="sm mut">Lần đầu Shopee gửi mã xác minh, ô nhập mã hiện ngay trên màn này. Sau đó robot giữ phiên đăng nhập, không phải nhập lại mỗi lần.</div>
            </div>
          </li>
          <li>
            <div>
              <b>Chỉ đọc số, khoảng 1 giờ một lần</b>
              <div className="sm mut">Đơn hàng, doanh thu, chi phí quảng cáo. Robot không bấm sửa, xoá hay tạo gì trong shop.</div>
            </div>
          </li>
          <li>
            <div>
              <b>Báo &ldquo;Mất kết nối&rdquo; khi Shopee đăng xuất</b>
              <div className="sm mut">Anh vào đây nhập lại mật khẩu hoặc mã. Đổi mật khẩu Shopee thì cũng nhập lại ở đây.</div>
            </div>
          </li>
        </ol>
      </div>
    </>
  );
}
