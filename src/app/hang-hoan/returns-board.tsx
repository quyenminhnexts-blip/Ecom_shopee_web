"use client";

import { useState } from "react";
import { RETURN_STATUS_LABEL, type ReturnParcel, type ReturnStatus } from "@/lib/mock/returns";
import { vnd } from "@/lib/format";

const FILTERS: { id: "tat-ca" | ReturnStatus; label: string }[] = [
  { id: "tat-ca", label: "Tất cả" },
  { id: "cho-kiem", label: "Chờ xác nhận" },
  { id: "dang-ve", label: "Đang về" },
  { id: "da-nhan", label: "Đã nhận đủ" },
  { id: "co-van-de", label: "Có vấn đề" },
];
const TAG: Record<ReturnStatus, string> = { "dang-ve": "t-warn", "cho-kiem": "t-bad", "da-nhan": "t-ok", "co-van-de": "t-bad" };

/** Bảng hàng hoàn: lọc theo tình trạng, tick kiện đã kiểm rồi xác nhận một lần. */
export function ReturnsBoard({ initial }: { initial: ReturnParcel[] }) {
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("tat-ca");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const count = (s: ReturnStatus) => rows.filter((r) => r.status === s).length;
  const set = (ids: Set<string>, status: ReturnStatus) => {
    setRows((rs) => rs.map((r) => (ids.has(r.id) ? { ...r, status } : r)));
    setPicked(new Set());
  };
  const shown = rows.filter((r) => filter === "tat-ca" || r.status === filter);
  const late = rows.filter((r) => r.status === "dang-ve" && r.sentDaysAgo > 10);
  const urgent = rows.filter((r) => r.status === "cho-kiem" && (r.claimDaysLeft ?? 99) <= 3);

  return (
    <>
      <div className="st4">
        {(["cho-kiem", "dang-ve", "da-nhan", "co-van-de"] as ReturnStatus[]).map((s) => (
          <div key={s}>
            <span className="sm mut">{s === "cho-kiem" ? "Chờ xác nhận" : RETURN_STATUS_LABEL[s]}</span>
            <b>{count(s)}</b>
          </div>
        ))}
      </div>

      {(late.length > 0 || urgent.length > 0) && (
        <div className="card" style={{ borderColor: "var(--warn)" }}>
          <h2>Cần chú ý</h2>
          <ul className="sm" style={{ margin: 0, paddingLeft: 18 }}>
            {urgent.map((r) => (
              <li key={r.id}>
                Kiện <b className="num">{r.orderSn}</b> còn {r.claimDaysLeft} ngày để khiếu nại. Quá hạn Shopee coi như shop đã nhận đủ.
              </li>
            ))}
            {late.map((r) => (
              <li key={r.id}>
                Kiện <b className="num">{r.orderSn}</b> gửi trả {r.sentDaysAgo} ngày vẫn chưa về, có thể đã thất lạc.
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <div className="top" style={{ marginBottom: 8 }}>
          <div className="range">
            {FILTERS.map((f) => (
              <button key={f.id} className={filter === f.id ? "btn on" : "btn"} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="range">
            <button className="btn" onClick={() => exportCsv(shown)}>
              Xuất Excel
            </button>
            <button className="btn" onClick={() => window.print()}>
              In / PDF
            </button>
            <button className="btn" disabled={!picked.size} onClick={() => set(picked, "co-van-de")}>
              Báo chưa nhận / có vấn đề
            </button>
            <button className="btn p" disabled={!picked.size} onClick={() => set(picked, "da-nhan")}>
              Xác nhận đã nhận đủ{picked.size ? ` (${picked.size})` : ""}
            </button>
          </div>
        </div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th />
                <th>Sản phẩm</th>
                <th>Mã đơn</th>
                <th>Lý do</th>
                <th className="r">Gửi trả</th>
                <th className="r">Giá trị</th>
                <th>Tình trạng</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="mut">
                    Không có kiện nào.
                  </td>
                </tr>
              )}
              {shown.map((r) => (
                <tr key={r.id}>
                  <td data-l="Chọn">
                    {r.status === "cho-kiem" && (
                      <input
                        type="checkbox"
                        className="chk"
                        checked={picked.has(r.id)}
                        aria-label={`Chọn kiện ${r.orderSn}`}
                        onChange={(e) => {
                          const n = new Set(picked);
                          if (e.target.checked) n.add(r.id);
                          else n.delete(r.id);
                          setPicked(n);
                        }}
                      />
                    )}
                  </td>
                  <td data-l="Sản phẩm">{r.product}</td>
                  <td data-l="Mã đơn" className="num">{r.orderSn}</td>
                  <td data-l="Lý do">{r.reason}</td>
                  <td data-l="Gửi trả" className="r num">{r.sentDaysAgo} ngày trước</td>
                  <td data-l="Giá trị" className="r num">{vnd(r.value)}</td>
                  <td data-l="Tình trạng">
                    <span className={`tag ${TAG[r.status]}`}>{RETURN_STATUS_LABEL[r.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sm mut">Tick các kiện đã về kho và đã kiểm, rồi bấm xác nhận một lần. Kiện sai hàng, thiếu, hoặc Shopee báo đã giao mà shop chưa nhận thì bấm “Báo chưa nhận / có vấn đề” để khiếu nại trước hạn.</p>
      </div>
    </>
  );
}

/** Tải danh sách đang xem thành file CSV (mở được bằng Excel). */
function exportCsv(rows: ReturnParcel[]) {
  const head = ["Mã đơn", "Sản phẩm", "Lý do", "Gửi trả (ngày trước)", "Giá trị", "Tình trạng"];
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const body = rows.map((r) => [r.orderSn, r.product, r.reason, r.sentDaysAgo, r.value, RETURN_STATUS_LABEL[r.status]].map(esc).join(","));
  const blob = new Blob(["\ufeff" + [head.map(esc).join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "hang-hoan.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}
