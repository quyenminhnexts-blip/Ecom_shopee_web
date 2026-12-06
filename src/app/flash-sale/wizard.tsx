"use client";

import { useState } from "react";
import { vnd } from "@/lib/format";

export interface FsProduct {
  name: string;
  price: number;
  stock: number;
}

const SLOTS = ["00:00–09:00", "09:00–12:00", "12:00–15:00", "15:00–17:00", "17:00–19:00", "19:00–21:00", "21:00–00:00"];
const HOW = [
  { id: "ngay", label: "Tạo ngay", desc: "Gửi lên Shopee ngay khi bấm tạo." },
  { id: "lich", label: "Lên lịch", desc: "Hệ thống gửi gần giờ chạy." },
  { id: "tu-dong", label: "Tự động", desc: "Tạo khung kế tiếp trước khi khung đang chạy kết thúc." },
];
const STEPS = ["Khung giờ", "Sản phẩm", "Giá và số lượng", "Kiểm tra và tạo"];
const MAX_QTY = 2000;

/** Tạo Flash Sale cho nhiều khung giờ một lần (4 bước). */
export function FlashSaleWizard({ products, dayLabel }: { products: FsProduct[]; dayLabel: string }) {
  const [step, setStep] = useState(1);
  const [how, setHow] = useState("ngay");
  const [slots, setSlots] = useState<string[]>(["12:00–15:00", "19:00–21:00", "21:00–00:00"]);
  const [picked, setPicked] = useState<string[]>(products.map((p) => p.name));
  const [disc, setDisc] = useState<Record<string, number>>(Object.fromEntries(products.map((p) => [p.name, 15])));
  const [qty, setQty] = useState<Record<string, number>>(Object.fromEntries(products.map((p) => [p.name, 10])));
  const [bulk, setBulk] = useState(15);
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState(false);

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chosen = products.filter((p) => picked.includes(p.name));
  const reset = () => {
    setStep(1);
    setChecked(false);
    setDone(false);
  };

  if (done) {
    return (
      <div className="card">
        <h2>{slots.length} Flash Sale đã tạo</h2>
        <ul style={{ paddingLeft: 18 }}>
          {slots.map((s) => (
            <li key={s}>
              <b className="num">
                {dayLabel} · {s}
              </b>{" "}
              · {chosen.length}/{chosen.length} sản phẩm đặt đúng giá <span className="tag t-ok">Đã tạo</span>
            </li>
          ))}
        </ul>
        <p className="sm mut">Bản thử: chưa gửi gì lên Shopee.</p>
        <button className="btn" onClick={reset}>
          Tạo đợt mới
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="wiz" aria-label="Các bước">
        {STEPS.map((s, i) => (
          <span key={s} className={i < step ? "on" : undefined}>
            {i + 1}. {s}
          </span>
        ))}
      </div>

      {step === 1 && (
        <div className="card">
          <h2>Cách tạo</h2>
          <div className="modes">
            {HOW.map((h) => (
              <label key={h.id} className="mode">
                <input type="radio" name="how" checked={how === h.id} onChange={() => setHow(h.id)} />
                <div>
                  <b>{h.label}</b>
                  <div className="sm mut">{h.desc}</div>
                </div>
              </label>
            ))}
          </div>
          <h2 style={{ marginTop: 16 }}>Khung giờ {dayLabel}</h2>
          <div className="slots">
            {SLOTS.map((s) => (
              <label key={s} className="slot">
                <input type="checkbox" checked={slots.includes(s)} onChange={() => setSlots(toggle(slots, s))} />
                <span className="num">{s}</span>
              </label>
            ))}
          </div>
          <div className="actions">
            <button className="btn p" disabled={!slots.length} onClick={() => setStep(2)}>
              Tiếp: chọn sản phẩm ({slots.length} khung)
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h2>Chọn sản phẩm</h2>
          {products.map((p) => (
            <label key={p.name} className="row" style={{ cursor: "pointer" }}>
              <span>
                <b>{p.name}</b>
                <div className="sm mut">
                  Giá {vnd(p.price)} · tồn kho {p.stock}
                </div>
              </span>
              <input type="checkbox" className="chk" checked={picked.includes(p.name)} onChange={() => setPicked(toggle(picked, p.name))} />
            </label>
          ))}
          <div className="actions">
            <button className="btn" onClick={() => setStep(1)}>
              Quay lại
            </button>
            <button className="btn p" disabled={!picked.length} onClick={() => setStep(3)}>
              Tiếp: chỉnh giá ({picked.length} sản phẩm)
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <h2>Giá Flash Sale</h2>
          <div className="row" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
            <label htmlFor="bulk">Giảm hàng loạt (%)</label>
            <input id="bulk" className="inp" style={{ width: 90 }} type="number" min={1} max={90} value={bulk} onChange={(e) => setBulk(Number(e.target.value))} />
            <button className="btn" onClick={() => setDisc(Object.fromEntries(chosen.map((p) => [p.name, bulk])))}>
              Áp dụng cho tất cả
            </button>
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th className="r">Giá gốc</th>
                  <th className="r">Giảm (%)</th>
                  <th className="r">Giá Flash Sale</th>
                  <th className="r">Số suất</th>
                </tr>
              </thead>
              <tbody>
                {chosen.map((p) => (
                  <tr key={p.name}>
                    <td data-l="Sản phẩm">{p.name}</td>
                    <td data-l="Giá gốc" className="r num">{vnd(p.price)}</td>
                    <td data-l="Giảm (%)" className="r">
                      <input
                        className="inp"
                        style={{ width: 80 }}
                        type="number"
                        min={1}
                        max={90}
                        value={disc[p.name]}
                        aria-label={`Giảm giá ${p.name}`}
                        onChange={(e) => setDisc({ ...disc, [p.name]: Number(e.target.value) })}
                      />
                    </td>
                    <td data-l="Giá Flash Sale" className="r num">
                      <b>{vnd(Math.round((p.price * (1 - (disc[p.name] || 0) / 100)) / 1000) * 1000)}</b>
                    </td>
                    <td data-l="Số suất" className="r">
                      <input
                        className="inp"
                        style={{ width: 80 }}
                        type="number"
                        min={1}
                        max={MAX_QTY}
                        value={qty[p.name]}
                        aria-label={`Số suất ${p.name}`}
                        onChange={(e) => setQty({ ...qty, [p.name]: Math.min(MAX_QTY, Number(e.target.value)) })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sm mut">Shopee giới hạn tối đa {MAX_QTY.toLocaleString("vi-VN")} suất mỗi sản phẩm.</p>
          <div className="actions">
            <button className="btn" onClick={() => setStep(2)}>
              Quay lại
            </button>
            <button className="btn p" onClick={() => setStep(4)}>
              Tiếp: kiểm tra
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="card">
          <h2>Kiểm tra trước khi tạo</h2>
          <div className="rows">
            <div>
              <span>Cách tạo</span>
              <b>{HOW.find((h) => h.id === how)?.label}</b>
            </div>
            <div>
              <span>Khung giờ</span>
              <b className="num" style={{ whiteSpace: "normal", textAlign: "right" }}>
                {dayLabel}: {slots.join(", ")}
              </b>
            </div>
            <div>
              <span>Sản phẩm</span>
              <b>{chosen.length}</b>
            </div>
            <div>
              <span>Tổng số suất mỗi khung</span>
              <b className="num">{chosen.reduce((s, p) => s + (qty[p.name] || 0), 0)}</b>
            </div>
          </div>
          <label className="row" style={{ justifyContent: "flex-start", cursor: "pointer" }}>
            <input type="checkbox" className="chk" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            Tôi đã kiểm tra giá và số lượng
          </label>
          <div className="actions">
            <button className="btn" onClick={() => setStep(3)}>
              Quay lại
            </button>
            <button className="btn p" disabled={!checked} onClick={() => setDone(true)}>
              Tạo {slots.length} Flash Sale
            </button>
          </div>
        </div>
      )}
    </>
  );
}
