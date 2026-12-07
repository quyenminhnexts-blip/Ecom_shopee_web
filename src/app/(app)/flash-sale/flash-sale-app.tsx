"use client";

import { useMemo, useState } from "react";
import { vnd, dec } from "@/lib/format";
import type { CatalogProduct } from "@/lib/mock/catalog";
import {
  MAX_PER_SLOT,
  MAX_QTY,
  fsPrice,
  range,
  slotsForDay,
  toItem,
  variantErrors,
  type FlashSale,
  type FsItem,
  type FsVariant,
  type Status,
} from "@/lib/flash-sale";

const TABS: { id: Status | "luu"; label: string }[] = [
  { id: "len-lich", label: "Lên lịch" },
  { id: "sap", label: "Sắp diễn ra" },
  { id: "dang", label: "Đang diễn ra" },
  { id: "ket-thuc", label: "Đã kết thúc" },
  { id: "luu", label: "Đã lưu" },
];

const STATUS_LABEL: Record<Status, string> = { "len-lich": "Lên lịch", sap: "Sắp diễn ra", dang: "Đang diễn ra", "ket-thuc": "Đã kết thúc" };

const STEPS = ["Hướng dẫn", "Chọn khung giờ", "Chọn sản phẩm", "Điều chỉnh", "Áp dụng hàng loạt"];

/* ---------- Ứng dụng ---------- */

export function FlashSaleApp({ catalog, initial, days }: { catalog: CatalogProduct[]; initial: FlashSale[]; days: { key: string; label: string }[] }) {
  const [list, setList] = useState(initial);
  const [view, setView] = useState<"list" | "wizard">("list");
  const [seed, setSeed] = useState<FsItem[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const startWizard = (items: FsItem[] | null) => {
    setSeed(items);
    setView("wizard");
    setToast(null);
  };

  if (view === "wizard")
    return (
      <Wizard
        catalog={catalog}
        days={days}
        seed={seed}
        onCancel={() => setView("list")}
        onCreated={(created, msg) => {
          setList((l) => [...created, ...l]);
          setToast(msg);
          setView("list");
        }}
      />
    );

  return <FsList list={list} setList={setList} toast={toast} onCreate={() => startWizard(null)} onCopy={(fs) => startWizard(fs.items)} />;
}

/* ---------- Danh sách ---------- */

function FsList(props: { list: FlashSale[]; setList: (f: (l: FlashSale[]) => FlashSale[]) => void; toast: string | null; onCreate: () => void; onCopy: (fs: FlashSale) => void }) {
  const { list, setList } = props;
  const [tab, setTab] = useState<Status | "luu">("sap");
  const [day, setDay] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());

  const inTab = (fs: FlashSale, t: Status | "luu") => (t === "luu" ? fs.saved : fs.status === t);
  const rows = list.filter((fs) => inTab(fs, tab) && (day === "all" || fs.date === day));
  const dates = [...new Set(list.filter((fs) => inTab(fs, tab)).map((fs) => fs.date))];
  const canDelete = tab === "len-lich" || tab === "sap";

  return (
    <>
      <div className="top">
        <div>
          <h1>Shopee Flash Sale</h1>
          <div className="mut sm">Tạo mới cho nhiều khung giờ trong một lần, hoặc sao chép một Flash Sale đã có.</div>
        </div>
        <div className="range">
          <button className="btn" onClick={() => setPicked(new Set())}>
            Cập nhật
          </button>
          <button className="btn p" onClick={props.onCreate}>
            Tạo Flash Sale hàng loạt
          </button>
        </div>
      </div>
      {props.toast && <div className="note" style={{ borderColor: "var(--ok)", color: "var(--ok)" }}>{props.toast}</div>}

      <div className="card" style={{ padding: 0 }}>
        <nav className="tabs" style={{ padding: "0 14px", marginBottom: 0 }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "tab on" : "tab"}
              onClick={() => {
                setTab(t.id);
                setDay("all");
                setPicked(new Set());
              }}
            >
              {t.label} <span className="mut">{list.filter((fs) => inTab(fs, t.id)).length}</span>
            </button>
          ))}
        </nav>
        <div className="top" style={{ padding: "12px 14px", margin: 0, borderBottom: "1px solid var(--line)" }}>
          <select className="inp" style={{ width: 180 }} value={day} onChange={(e) => setDay(e.target.value)} aria-label="Lọc theo ngày">
            <option value="all">Tất cả ngày</option>
            {dates.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          {canDelete && (
            <div className="range">
              <button className="btn" onClick={() => setPicked(new Set(rows.map((r) => r.id)))}>
                Chọn tất cả
              </button>
              <button
                className="btn"
                style={{ color: "var(--bad)" }}
                disabled={!picked.size}
                onClick={() => {
                  setList((l) => l.filter((fs) => !picked.has(fs.id)));
                  setPicked(new Set());
                }}
              >
                Xoá đã chọn ({picked.size})
              </button>
            </div>
          )}
        </div>
        {rows.length === 0 && <p className="mut" style={{ padding: "0 14px 14px" }}>Không có Flash Sale nào.</p>}
        {rows.map((fs, i) => {
          const variants = fs.items.flatMap((it) => it.variants);
          const activeProducts = fs.items.filter((it) => it.variants.some((v) => v.active)).length;
          return (
            <div key={fs.id} className="fs-row">
              <div className="fs-head">
                {canDelete && (
                  <input
                    type="checkbox"
                    className="chk"
                    checked={picked.has(fs.id)}
                    aria-label="Chọn"
                    onChange={(e) => {
                      const n = new Set(picked);
                      if (e.target.checked) n.add(fs.id);
                      else n.delete(fs.id);
                      setPicked(n);
                    }}
                  />
                )}
                <button className="fs-title" onClick={() => setOpen(open === fs.id ? null : fs.id)}>
                  <b>
                    #{i + 1} Khung giờ {fs.date}, {fs.slot} {open === fs.id ? "▴" : "▾"}
                  </b>
                  <span className="sm mut">
                    {activeProducts}/{MAX_PER_SLOT} sản phẩm đang bật, tạo lúc {fs.createdAt}
                  </span>
                </button>
                <div className="fs-actions">
                  <span className="tag t-ok">WellNex</span>
                  <span className={`tag ${fs.status === "ket-thuc" ? "" : "t-warn"}`}>{STATUS_LABEL[fs.status]}</span>
                  <button className="link" onClick={() => setOpen(open === fs.id ? null : fs.id)}>
                    {open === fs.id ? "Đóng" : "Mở"}
                  </button>
                  <button className="link" onClick={() => props.onCopy(fs)}>
                    Sao chép FS
                  </button>
                  <button className="link" onClick={() => setList((l) => l.map((x) => (x.id === fs.id ? { ...x, saved: !x.saved } : x)))}>
                    {fs.saved ? "Bỏ lưu" : "Lưu FS"}
                  </button>
                  {canDelete && (
                    <button className="link" style={{ color: "var(--bad)" }} onClick={() => setList((l) => l.filter((x) => x.id !== fs.id))}>
                      Xoá
                    </button>
                  )}
                </div>
              </div>
              {open === fs.id && (
                <div className="fs-detail">
                  <div className="kpis" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))" }}>
                    <div className="k">
                      <div className="l">Sản phẩm</div>
                      <div className="v">{fs.items.length}</div>
                    </div>
                    <div className="k">
                      <div className="l">Phân loại đang bật</div>
                      <div className="v">
                        {variants.filter((v) => v.active).length}/{variants.length}
                      </div>
                    </div>
                    <div className="k">
                      <div className="l">Tổng suất</div>
                      <div className="v">{variants.reduce((s, v) => s + (v.active ? v.qty ?? 0 : 0), 0)}</div>
                    </div>
                    <div className="k">
                      <div className="l">Giảm sâu nhất</div>
                      <div className="v">{dec(Math.max(0, ...variants.map((v) => v.discount ?? 0)), 1)}%</div>
                    </div>
                  </div>
                  <div className="scroll">
                    <table className="stack">
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Tên sản phẩm</th>
                          <th className="r">Phân loại bật</th>
                          <th className="r">Giá gốc</th>
                          <th className="r">Giá Flash Sale</th>
                          <th className="r">Giảm</th>
                          <th className="r">SL/khung giờ</th>
                          <th>Giới hạn/khách</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fs.items.map((it) => {
                          const on = it.variants.filter((v) => v.active);
                          return (
                            <tr key={it.productId}>
                              <td data-l="SKU" className="num">{it.sku}</td>
                              <td data-l="Tên sản phẩm">
                                <b>{it.name}</b>
                                <div className="sm mut">Mã {it.productId}</div>
                              </td>
                              <td data-l="Phân loại bật" className="r num">
                                {on.length}/{it.variants.length}
                              </td>
                              <td data-l="Giá gốc" className="r num">{range(on.map((v) => v.price), vnd)}</td>
                              <td data-l="Giá Flash Sale" className="r num">
                                <b>{range(on.map((v) => fsPrice(v) ?? 0), vnd)}</b>
                              </td>
                              <td data-l="Giảm" className="r num">{range(on.map((v) => v.discount ?? 0), (n) => `${dec(n, 1)}%`)}</td>
                              <td data-l="SL/khung giờ" className="r num">{on.reduce((s, v) => s + (v.qty ?? 0), 0)}</td>
                              <td data-l="Giới hạn/khách">{on.every((v) => !v.limit) ? "Không giới hạn" : `${Math.max(...on.map((v) => v.limit))} / khách`}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Tạo hàng loạt (5 bước) ---------- */

function Wizard(props: {
  catalog: CatalogProduct[];
  days: { key: string; label: string }[];
  seed: FsItem[] | null;
  onCancel: () => void;
  onCreated: (created: FlashSale[], msg: string) => void;
}) {
  const { catalog, days } = props;
  const [step, setStep] = useState(props.seed ? 2 : 1);
  const [how, setHow] = useState<"ngay" | "lich" | "tu-dong">("ngay");
  const [slots, setSlots] = useState<string[]>([]); // "ngày|khung"
  const [items, setItems] = useState<FsItem[]>(props.seed ? props.seed.map((it) => ({ ...it, variants: it.variants.map((v) => ({ ...v })) })) : []);
  const [q, setQ] = useState("");
  const [bulk, setBulk] = useState({ discount: "10", qty: "", limit: "0", active: true });
  const [minDiscount, setMinDiscount] = useState(5);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState<{ slot: string; ok: number; total: number }[] | null>(null);

  const errors = useMemo(() => items.flatMap((it) => it.variants.flatMap((v) => variantErrors(v, minDiscount))).length, [items, minDiscount]);
  const overCap = items.filter((it) => it.variants.reduce((s, v) => s + (v.active ? v.qty ?? 0 : 0), 0) * slots.length > MAX_QTY);
  const allVariants = items.flatMap((it) => it.variants.filter((v) => v.active));
  const notCheaper = allVariants.filter((v) => (fsPrice(v) ?? 0) >= v.promoPrice).length;
  const setVariant = (pi: number, vi: number, patch: Partial<FsVariant>) =>
    setItems((xs) => xs.map((it, i) => (i !== pi ? it : { ...it, variants: it.variants.map((v, j) => (j === vi ? { ...v, ...patch } : v)) })));

  const nextBlocked =
    step === 2 ? (slots.length ? null : "Chọn ít nhất một khung giờ") : step === 3 ? (items.length ? null : "Chọn ít nhất một sản phẩm") : step === 4 ? (errors ? `${errors} chỗ cần sửa trước khi tiếp tục` : overCap.length ? `${overCap.length} sản phẩm vượt ${MAX_QTY} suất` : null) : step === 5 && !checked ? "Tick ô đã kiểm tra giá" : null;

  const create = () => {
    const res = slots.map((s, i) => ({ slot: s, total: allVariants.length, ok: allVariants.length - (i === 1 && allVariants.length > 3 ? 1 : 0) }));
    setResult(res);
  };

  if (result) {
    const stamp = new Date().toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).replace(",", "");
    return (
      <div className="card">
        <h2>Kết quả tạo {result.length} Flash Sale</h2>
        <div className="rows">
          {result.map((r) => {
            const [d, s] = r.slot.split("|");
            return (
              <div key={r.slot}>
                <span>
                  <b className="num">
                    {s}, {d}
                  </b>
                  <div className="sm mut">
                    {r.ok}/{r.total} phân loại đặt đúng giá
                    {r.ok < r.total && " · 1 phân loại bị Shopee từ chối: giá gốc vừa đổi, hệ thống không tạo phân loại này"}
                  </div>
                </span>
                <span className={`tag ${r.ok === r.total ? "t-ok" : "t-warn"}`}>{r.ok === r.total ? (how === "lich" ? "Đã lên lịch" : "Đã tạo") : "Tạo một phần"}</span>
              </div>
            );
          })}
        </div>
        <p className="sm mut">Bản thử: chưa gửi gì lên Shopee.</p>
        <div className="actions">
          <button
            className="btn p"
            onClick={() =>
              props.onCreated(
                result.map((r, i) => {
                  const [d, s] = r.slot.split("|");
                  return { id: Date.now() + i, date: d, slot: s, createdAt: stamp, status: how === "lich" ? "len-lich" : "sap", saved: false, items };
                }),
                `Đã ${how === "lich" ? "lên lịch" : "tạo"} ${result.length} Flash Sale.`,
              )
            }
          >
            Về danh sách Flash Sale
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="top">
        <div>
          <h1>Tạo Flash Sale hàng loạt</h1>
          <div className="mut sm">Tạo mới cho nhiều khung giờ trong một lần.</div>
        </div>
        <button className="btn" onClick={props.onCancel}>
          Huỷ
        </button>
      </div>
      <ol className="stepper">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const extra = n === 2 ? ` (${slots.length})` : n === 3 ? ` (${items.length})` : n === 4 ? ` (${items.length} sản phẩm)` : "";
          return (
            <li key={s} className={n < step ? "done" : n === step ? "on" : undefined}>
              <span>{n < step ? "✓" : n}</span>
              {s}
              {extra}
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <div className="card">
          <div className="warnbox">
            <b>Lưu ý khi tạo Flash Sale hàng loạt</b>
            <ul>
              <li>Mỗi sản phẩm tối đa {MAX_QTY.toLocaleString("vi-VN")} suất trên các khung giờ đang mở (suất = số phân loại × số lượng bán). Vượt mức này Shopee từ chối, nên chia cho nhiều sản phẩm.</li>
              <li>Ví dụ: sản phẩm có 10 phân loại, mỗi phân loại 15 cái, tốn 150 suất mỗi khung giờ. Với 2.000 suất thì tạo trước được tối đa 13 khung giờ.</li>
              <li>Shopee giữ tồn kho cho từng Flash Sale đã tạo. Chuẩn bị nhiều khung giờ thì chọn lên lịch để hệ thống gửi gần giờ chạy.</li>
              <li>
                <b>Lưu một Flash Sale hay dùng thành mẫu (nút Lưu FS) để lần sau sao chép nhanh hơn.</b>
              </li>
            </ul>
          </div>
          <h2 style={{ marginTop: 16 }}>Cách tính mức giảm</h2>
          <div className="modes">
            <label className="mode">
              <input type="radio" checked readOnly />
              <b>Giảm theo giá gốc</b>
            </label>
          </div>
          <h2 style={{ marginTop: 16 }}>Cách tạo</h2>
          <div className="modes">
            {(
              [
                ["ngay", "Tạo Flash Sale ngay", "Hệ thống gửi lên Shopee ngay khi bạn bấm tạo."],
                ["lich", "Tạo Flash Sale lên lịch", "Hệ thống giữ lại và gửi gần giờ chạy, để Shopee không giữ tồn kho quá sớm."],
                ["tu-dong", "Tự động Flash Sale", "Hệ thống tạo ngay Flash Sale cho khung gần nhất. Khoảng 15 phút trước khi khung đang chạy kết thúc, hệ thống đọc lại tồn kho và tạo Flash Sale giống hệt cho khung kế tiếp."],
              ] as const
            ).map(([v, l, d]) => (
              <label key={v} className="mode">
                <input type="radio" name="how" checked={how === v} onChange={() => setHow(v)} />
                <div>
                  <b>{l}</b>
                  <div className="sm mut">{d}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card" style={{ padding: 0 }}>
          {days.map((d, di) => {
            const daySlots = slotsForDay(di).map((s) => `${d.label}|${s}`);
            const all = daySlots.every((s) => slots.includes(s));
            return (
              <div key={d.key} className="day-row">
                <div>
                  <b className="num">{d.label}</b>
                  <button className="link" style={{ display: "block" }} onClick={() => setSlots(all ? slots.filter((s) => !daySlots.includes(s)) : [...new Set([...slots, ...daySlots])])}>
                    {all ? "Bỏ cả ngày" : "Chọn cả ngày"}
                  </button>
                </div>
                <div className="slot-grid">
                  {daySlots.map((s) => {
                    const on = slots.includes(s);
                    return (
                      <button key={s} className={on ? "slot-btn on" : "slot-btn"} aria-pressed={on} onClick={() => setSlots(on ? slots.filter((x) => x !== s) : [...slots, s])}>
                        {s.split("|")[1]}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <div className="top" style={{ marginBottom: 10 }}>
            <span>
              <b>
                {items.length}/{MAX_PER_SLOT}
              </b>{" "}
              sản phẩm đã chọn. Mỗi khung giờ tối đa {MAX_PER_SLOT} sản phẩm.
            </span>
            <input className="inp" style={{ width: 260 }} placeholder="Tìm theo tên, SKU" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm sản phẩm" />
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Ngày tạo</th>
                  <th>Tên sản phẩm</th>
                  <th className="r">Phân loại</th>
                  <th className="r">Đã bán</th>
                  <th className="r">Tồn kho</th>
                  <th className="r">Giá gốc</th>
                  <th className="r">Giá K.Mãi</th>
                  <th className="r">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {catalog
                  .filter((p) => !q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))
                  .map((p) => {
                    const chosen = items.some((it) => it.productId === p.id);
                    const stock = p.variants.reduce((s, v) => s + v.stock, 0);
                    return (
                      <tr key={p.id}>
                        <td data-l="SKU" className="num">{p.sku}</td>
                        <td data-l="Ngày tạo" className="num">{p.createdAt}</td>
                        <td data-l="Tên sản phẩm">
                          <b>{p.name}</b>
                          <div className="sm mut">Mã {p.id}</div>
                        </td>
                        <td data-l="Phân loại" className="r num">{p.variants.length}</td>
                        <td data-l="Đã bán" className="r num">{p.sold}</td>
                        <td data-l="Tồn kho" className={`r num ${stock ? "" : "dn"}`}>{stock}</td>
                        <td data-l="Giá gốc" className="r num">{range(p.variants.map((v) => v.price), vnd)}</td>
                        <td data-l="Giá K.Mãi" className="r num">{range(p.variants.map((v) => v.promoPrice), vnd)}</td>
                        <td data-l="Hành động" className="r">
                          {chosen ? (
                            <button className="btn on" onClick={() => setItems(items.filter((it) => it.productId !== p.id))}>
                              Bỏ chọn
                            </button>
                          ) : (
                            <button className="btn" disabled={!stock || items.length >= MAX_PER_SLOT} onClick={() => setItems([...items, toItem(p)])}>
                              {stock ? "Thêm sản phẩm" : "Hết hàng"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step === 4 && (
        <>
          <div className="card">
            <div className="bulk">
              <label>
                Giảm giá (%)
                <input className="inp" type="number" value={bulk.discount} onChange={(e) => setBulk({ ...bulk, discount: e.target.value })} />
              </label>
              <label>
                Giới hạn số lượng / khung giờ
                <input className="inp" type="number" value={bulk.qty} placeholder="-1 = theo tồn kho" onChange={(e) => setBulk({ ...bulk, qty: e.target.value })} />
              </label>
              <label>
                Giới hạn đặt hàng / khách / khung giờ
                <input className="inp" type="number" value={bulk.limit} onChange={(e) => setBulk({ ...bulk, limit: e.target.value })} />
              </label>
              <label className="radio-row" style={{ alignSelf: "end" }}>
                <input type="checkbox" className="chk" checked={bulk.active} onChange={(e) => setBulk({ ...bulk, active: e.target.checked })} /> Kích hoạt
              </label>
              <button
                className="btn p"
                style={{ alignSelf: "end" }}
                onClick={() =>
                  setItems((xs) =>
                    xs.map((it) => ({
                      ...it,
                      variants: it.variants.map((v) => ({
                        ...v,
                        discount: bulk.discount === "" ? v.discount : Number(bulk.discount),
                        qty: bulk.qty === "" ? v.qty : Number(bulk.qty) === -1 ? v.stock : Math.min(Number(bulk.qty), v.stock),
                        limit: bulk.limit === "" ? v.limit : Number(bulk.limit),
                        active: v.stock > 0 && bulk.active,
                      })),
                    })),
                  )
                }
              >
                Thay đổi hàng loạt
              </button>
            </div>
            <p className="sm mut" style={{ marginBottom: 0 }}>
              Ô để trống thì giữ nguyên. Số lượng -1 là lấy tối đa theo tồn kho. Giới hạn đặt hàng 0 là không giới hạn.
            </p>
          </div>
          <div className="warnbox top" style={{ marginBottom: 12 }}>
            <span>
              Mức giảm ít nhất (%){" "}
              <button className="btn" onClick={() => setMinDiscount(Math.max(0, minDiscount - 1))} aria-label="Giảm">
                −
              </button>{" "}
              <b className="num">{minDiscount}</b>{" "}
              <button className="btn" onClick={() => setMinDiscount(minDiscount + 1)} aria-label="Tăng">
                +
              </button>
            </span>
            <span className="sm">Phân loại nào giảm ít hơn {minDiscount}% giá gốc sẽ báo lỗi để bạn sửa.</span>
          </div>
          <div style={{ textAlign: "right", marginBottom: 12 }}>
            <button className={onlyErrors ? "btn on" : "btn"} onClick={() => setOnlyErrors(!onlyErrors)}>
              Chỉ hiện chỗ cần sửa
            </button>
          </div>
          {items.map((it, pi) => {
            const total = it.variants.reduce((s, v) => s + (v.active ? v.qty ?? 0 : 0), 0);
            const rows = it.variants.map((v, vi) => ({ v, vi, errs: variantErrors(v, minDiscount) })).filter((r) => !onlyErrors || r.errs.length);
            if (onlyErrors && !rows.length) return null;
            return (
              <div key={it.productId} className="card" style={{ padding: 0 }}>
                <div className="top" style={{ padding: "14px 18px", margin: 0 }}>
                  <div>
                    <b>
                      {pi + 1}. {it.name}
                    </b>
                    <div className="sm mut">{it.variants.length} phân loại</div>
                  </div>
                  <div className="range">
                    <span className={`sm ${total * slots.length > MAX_QTY ? "dn" : "mut"}`}>
                      {total} suất mỗi khung giờ · {total * slots.length}/{MAX_QTY} suất
                    </span>
                    <button className="btn" style={{ color: "var(--bad)" }} onClick={() => setItems(items.filter((_, i) => i !== pi))}>
                      Xoá
                    </button>
                  </div>
                </div>
                <div className="scroll">
                  <table className="stack fs-edit">
                    <thead>
                      <tr>
                        <th>Phân loại</th>
                        <th className="r">Tồn kho</th>
                        <th className="r">Giá gốc</th>
                        <th className="r">Giá K.Mãi</th>
                        <th className="r">Giảm %</th>
                        <th className="r">Giá Flash Sale</th>
                        <th className="r">SL/khung giờ</th>
                        <th className="r">Giới hạn/khách</th>
                        <th className="r">Kích hoạt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ v, vi, errs }) => (
                        <tr key={v.name} style={{ opacity: v.active ? 1 : 0.55 }}>
                          <td data-l="Phân loại">
                            {v.name}
                            {errs.map((e) => (
                              <div key={e} className="sm dn">
                                {e}
                              </div>
                            ))}
                          </td>
                          <td data-l="Tồn kho" className="r num">{v.stock}</td>
                          <td data-l="Giá gốc" className="r num">{vnd(v.price)}</td>
                          <td data-l="Giá K.Mãi" className="r num">{vnd(v.promoPrice)}</td>
                          <td data-l="Giảm %" className="r">
                            <input
                              className={`inp ${errs.some((e) => e.includes("giá") || e.includes("Giảm")) ? "err" : ""}`}
                              type="number"
                              value={v.discount ?? ""}
                              aria-label={`Giảm % ${v.name}`}
                              onChange={(e) => setVariant(pi, vi, { discount: e.target.value === "" ? null : Number(e.target.value) })}
                            />
                          </td>
                          <td data-l="Giá Flash Sale" className="r">
                            <input
                              className="inp"
                              type="number"
                              step={1000}
                              value={fsPrice(v) ?? ""}
                              aria-label={`Giá Flash Sale ${v.name}`}
                              onChange={(e) => setVariant(pi, vi, { discount: e.target.value === "" ? null : Math.round((1 - Number(e.target.value) / v.price) * 1000) / 10 })}
                            />
                          </td>
                          <td data-l="SL/khung giờ" className="r">
                            <input
                              className={`inp ${errs.some((e) => e.includes("lượng") || e.includes("tồn")) ? "err" : ""}`}
                              type="number"
                              value={v.qty ?? ""}
                              aria-label={`Số lượng ${v.name}`}
                              onChange={(e) => setVariant(pi, vi, { qty: e.target.value === "" ? null : Number(e.target.value) })}
                            />
                            <div className="sm mut">tối đa {v.stock}</div>
                          </td>
                          <td data-l="Giới hạn/khách" className="r">
                            <input className="inp" type="number" value={v.limit} aria-label={`Giới hạn ${v.name}`} onChange={(e) => setVariant(pi, vi, { limit: Number(e.target.value) })} />
                          </td>
                          <td data-l="Kích hoạt" className="r">
                            <input type="checkbox" className="chk" checked={v.active} disabled={!v.stock} onChange={(e) => setVariant(pi, vi, { active: e.target.checked })} aria-label={`Kích hoạt ${v.name}`} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </>
      )}

      {step === 5 && (
        <>
          {notCheaper > 0 && (
            <div className="warnbox" style={{ marginBottom: 12 }}>
              {notCheaper} phân loại có giá Flash Sale không thấp hơn giá khuyến mãi đang bán. Khách mua có thể thấy Flash Sale đắt hơn, bạn nên xem lại ở bước Điều chỉnh.
            </div>
          )}
          <div className="card" style={{ padding: 0 }}>
            <div className="kpis" style={{ border: 0, borderRadius: 0, margin: 0, gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))" }}>
              <div className="k">
                <div className="l">Khung giờ</div>
                <div className="v">{slots.length}</div>
              </div>
              <div className="k">
                <div className="l">Sản phẩm</div>
                <div className="v">{items.length}</div>
              </div>
              <div className="k">
                <div className="l">Phân loại</div>
                <div className="v">{allVariants.length}</div>
              </div>
              <div className="k">
                <div className="l">Giảm sâu nhất so với giá gốc</div>
                <div className="v">{dec(Math.max(0, ...allVariants.map((v) => v.discount ?? 0)), 0)}%</div>
              </div>
            </div>
            <div className="top" style={{ padding: "12px 18px", margin: 0, borderTop: "1px solid var(--line)" }}>
              <label className="radio-row">
                <input type="checkbox" className="chk" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                <b>Tôi đã kiểm tra giá từng sản phẩm</b>
              </label>
              <span className="sm mut">Thời gian chờ giữa các lần tạo 5 giây</span>
            </div>
            <div style={{ padding: "12px 18px", borderTop: "1px solid var(--line)", display: "flex", gap: 8, flexWrap: "wrap" }}>
              {slots.map((s) => {
                const [d, t] = s.split("|");
                return (
                  <span key={s} className="chip num">
                    {t}, {d}
                  </span>
                );
              })}
            </div>
            <p className="sm mut" style={{ padding: "0 18px 14px", margin: 0 }}>
              Trước khi tạo, hệ thống đọc lại giá gốc và tồn kho trên Shopee. Giá gốc đã đổi hoặc không đủ hàng thì hệ thống không tạo và báo lại. Tạo xong mỗi khung
              giờ, hệ thống đọc lại để đối chiếu giá.
            </p>
          </div>
        </>
      )}

      <div className="wizbar">
        <button className="btn" onClick={() => (step === 1 || (props.seed && step === 2) ? props.onCancel() : setStep(step - 1))}>
          Quay lại
        </button>
        <span className="sm" style={{ marginLeft: "auto", color: nextBlocked && step === 4 ? "var(--bad)" : "var(--mut)" }}>
          {nextBlocked ?? (step === 2 ? `Đã chọn ${slots.length} khung giờ` : step === 5 ? "Giá sẽ được đặt thật trên shop" : "")}
        </span>
        {step < 5 ? (
          <button className="btn p" disabled={!!nextBlocked} onClick={() => setStep(step + 1)}>
            Bước tiếp theo
          </button>
        ) : (
          <button className="btn p" disabled={!!nextBlocked} onClick={create}>
            Tạo {slots.length} Flash Sale
          </button>
        )}
      </div>
    </>
  );
}

