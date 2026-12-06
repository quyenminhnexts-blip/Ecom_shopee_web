"use client";

import { useState } from "react";
import { dec, vnd } from "@/lib/format";
import type { AutoLog, LogSource } from "@/lib/mock/shop-ops";

export interface CampaignSetting {
  id: string;
  name: string;
  budget: number;
  spentToday: number;
  roas: number;
  /** ROAS mục tiêu hệ thống đang áp cho chiến dịch. */
  target: number;
  adjustments: number;
  on: boolean;
}

type Mode = "co-ban" | "nang-cao" | "tat";
type Limit = "khong" | "thang" | "ngay";

const MODES: { id: Mode; title: string; desc: string; badge?: string }[] = [
  { id: "co-ban", title: "Cài đặt cơ bản", desc: "Hệ thống điều chỉnh các chiến dịch bật tối ưu tự động theo ROAS mục tiêu.", badge: "Khuyên dùng" },
  { id: "nang-cao", title: "Cài đặt nâng cao", desc: "Thêm giới hạn ngân sách ngày hoặc tháng, chọn chiến dịch và mức tối đa một ngày." },
  { id: "tat", title: "Không chạy tự động", desc: "Hệ thống không điều chỉnh chiến dịch nào. Cài đặt đã lưu vẫn được giữ để bật lại khi cần." },
];

const BASIC_RULES = [
  ["Tăng ngân sách khi đạt mục tiêu", "Chiến dịch đạt ROAS và đang tiêu tốt thì tăng ngân sách để không hết tiền giữa giờ ra đơn."],
  ["Mở rộng khi tiêu chậm", "Tiêu chậm thì hạ ROAS mục tiêu để chiến dịch chạy rộng hơn, không thấp quá mức an toàn."],
  ["Siết khi kém", "ROAS kém thì nâng ROAS mục tiêu. Nhiều ngày vẫn kém thì nhắc bạn kiểm tra mã giảm giá, giá bán, đánh giá."],
  ["Nâng ROAS ở giờ bán kém", "Giờ ít đơn thì tạm nâng ROAS mục tiêu, giờ đông đơn trả lại như cũ."],
  ["Về ngân sách khởi điểm lúc 0h", "Đầu ngày ngân sách các chiến dịch về mức bạn đặt trên Shopee."],
];

const KINDS = [
  { v: "loi-nhuan", l: "Ưu tiên lợi nhuận" },
  { v: "ton", l: "Hàng tồn (sắp có)", off: true },
  { v: "het-trend", l: "Hết trend (sắp có)", off: true },
  { v: "sale", l: "Ngày sale (sắp có)", off: true },
];

const SOURCES: ("Tất cả" | LogSource)[] = ["Tất cả", "Hệ thống tự động", "Yêu cầu của bạn", "Đội ngũ hỗ trợ", "Ngoài ShopOps"];

const hhmm = () => new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

function Help({ text }: { text: string }) {
  return (
    <span className="help" title={text} aria-label={text} tabIndex={0}>
      ?
    </span>
  );
}

export function AutoAds({ campaigns, roas30, log: initialLog, target: initialTarget }: { campaigns: CampaignSetting[]; roas30: number | null; log: AutoLog[]; target: number }) {
  const [running, setRunning] = useState<Mode>("co-ban");
  const [mode, setMode] = useState<Mode>("co-ban");
  const [target, setTarget] = useState(String(initialTarget));
  const [limit, setLimit] = useState<Limit>("khong");
  const [limitValue, setLimitValue] = useState("10000000");
  const [camps, setCamps] = useState(campaigns.map((c) => ({ ...c, kind: "loi-nhuan", max: "", saveWeak: false })));
  const [night, setNight] = useState(true);
  const [proposal, setProposal] = useState<string | null>(campaigns[0]?.name ?? null);
  const [log, setLog] = useState(initialLog);
  const [src, setSrc] = useState<(typeof SOURCES)[number]>("Tất cả");
  const [saved, setSaved] = useState(false);

  const add = (action: AutoLog["action"], detail: string) => setLog((l) => [{ time: hhmm(), action, detail, source: "Yêu cầu của bạn" }, ...l]);
  const setCamp = (i: number, patch: Partial<(typeof camps)[number]>) => setCamps((cs) => cs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = () => {
    setRunning(mode);
    setSaved(true);
    add("Đổi cài đặt", `Lưu và chạy theo ${MODES.find((m) => m.id === mode)?.title.toLowerCase()}, ROAS mục tiêu ${target}`);
  };
  const shown = log.filter((l) => src === "Tất cả" || l.source === src);

  return (
    <>
      {proposal && (
        <div className="card" style={{ borderColor: "var(--acc)" }}>
          <h2>Chờ duyệt: đề nghị tăng ngân sách</h2>
          <p className="sm" style={{ marginTop: -4 }}>
            “{proposal}” đã tiêu gần hết ngân sách ngày nhưng ROAS chưa đạt mục tiêu. Hệ thống không tự tăng trong trường hợp này mà hỏi bạn trước.
          </p>
          <div className="actions">
            {[20, 30].map((p) => (
              <button
                key={p}
                className="btn p"
                onClick={() => {
                  add("Tăng ngân sách", `${proposal}: duyệt tăng ${p}% ngân sách`);
                  setProposal(null);
                }}
              >
                Tăng {p}%
              </button>
            ))}
            <button
              className="btn"
              onClick={() => {
                add("Đổi cài đặt", `${proposal}: không tăng ngân sách`);
                setProposal(null);
              }}
            >
              Không tăng
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <h2>Shop đang chạy theo</h2>
        <p className="sm mut" style={{ marginTop: -6 }}>
          Chọn một kiểu chạy. Kiểu đã có cài đặt thì shop chạy theo ngay. Kiểu chưa có cài đặt thì bạn điền và lưu ở dưới để bắt đầu chạy.
        </p>
        <div className="modes">
          {MODES.map((m) => (
            <label key={m.id} className="mode">
              <input
                type="radio"
                name="mode"
                checked={mode === m.id}
                onChange={() => {
                  setMode(m.id);
                  setSaved(false);
                }}
              />
              <div>
                <b>{m.title}</b> {m.badge && <span className="tag t-ok">{m.badge}</span>}{" "}
                {running === m.id && <span className="tag" style={{ background: "var(--ink)", color: "var(--bg)" }}>Đang chạy</span>}
                <div className="sm mut">{m.desc}</div>
              </div>
            </label>
          ))}
        </div>
        {mode !== running && mode !== "tat" && (
          <p className="sm" style={{ marginBottom: 0 }}>
            Bạn điền cài đặt ở dưới rồi bấm Lưu để shop chạy theo kiểu này. Tới lúc đó shop vẫn chạy theo {MODES.find((m) => m.id === running)?.title.toLowerCase()}.
          </p>
        )}
      </div>

      {mode === "tat" ? (
        <div className="card">
          <h2>Không chạy tự động</h2>
          <p>Hệ thống sẽ không điều chỉnh chiến dịch nào. Cài đặt cũ vẫn được giữ.</p>
          <button className="btn p" disabled={running === "tat"} onClick={save}>
            {running === "tat" ? "Đang tắt tự động" : "Tắt chạy tự động"}
          </button>
        </div>
      ) : (
        <>
          <div className="g2">
            <div className="card">
              <h2>ROAS mục tiêu</h2>
              <p className="sm mut" style={{ marginTop: -6 }}>
                Mức hiệu quả bạn muốn đạt cho cả shop: mỗi 1 đồng quảng cáo mang về bao nhiêu đồng doanh thu.
              </p>
              <input className="inp" style={{ width: "100%" }} type="number" step="0.1" min="1" inputMode="decimal" value={target} aria-label="ROAS mục tiêu" onChange={(e) => setTarget(e.target.value)} />
              <p className="sm mut">ROAS quảng cáo 30 ngày của shop: {roas30 == null ? "—" : dec(roas30, 1)}</p>
              <p className="sm mut" style={{ marginBottom: 0 }}>
                Hệ thống chỉnh từng chiến dịch để ROAS chung tiến về mục tiêu, không ghi đè ROAS từng chiến dịch trên Shopee. ROAS chung chỉ tính các chiến dịch đang bật tối ưu.
              </p>
            </div>

            {mode === "nang-cao" ? (
              <div className="card">
                <h2>Giới hạn ngân sách</h2>
                {(
                  [
                    ["khong", "Không giới hạn, chạy theo ROAS", "Ngân sách đi theo doanh số: hệ thống chỉ chi thêm khi ROAS đạt mục tiêu, nên ngày bán tốt không bị chặn bởi một con số cố định."],
                    ["thang", "Giới hạn ngân sách tháng", "Hệ thống tự chia theo ngày: ngày quảng cáo hiệu quả tiêu nhiều hơn, ngày kém tiêu ít đi, tổng cả tháng không vượt số này."],
                    ["ngay", "Giới hạn ngân sách ngày", "Tổng chi tiêu quảng cáo cả shop mỗi ngày không vượt số này."],
                  ] as [Limit, string, string][]
                ).map(([v, l, d]) => (
                  <label key={v} className="radio-row">
                    <input type="radio" name="limit" checked={limit === v} onChange={() => setLimit(v)} />
                    <span>
                      {l} {v === "khong" && <span className="tag t-ok">Khuyên dùng</span>}
                      {limit === v && <span className="sm mut" style={{ display: "block" }}>{d}</span>}
                    </span>
                  </label>
                ))}
                {limit !== "khong" && (
                  <div className="row" style={{ justifyContent: "flex-start" }}>
                    <input className="inp" style={{ flex: 1 }} type="number" inputMode="numeric" value={limitValue} onChange={(e) => setLimitValue(e.target.value)} aria-label="Giới hạn ngân sách" />
                    <span className="mut">đồng / {limit === "thang" ? "tháng" : "ngày"}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="card">
                <h2>Hệ thống sẽ làm gì</h2>
                {BASIC_RULES.map(([t, d]) => (
                  <div key={t} className="task">
                    <b>{t}</b>
                    <p className="mut">{d}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h2>{mode === "nang-cao" ? "Sản phẩm muốn đẩy" : "Tối ưu từng chiến dịch"}</h2>
            <p className="sm mut" style={{ marginTop: -6 }}>
              Bật chiến dịch muốn hệ thống điều chỉnh ngân sách và ROAS. Chiến dịch tắt thì hệ thống không đụng tới. Muốn đẩy sản phẩm nào thì tạo chiến dịch cho
              sản phẩm đó trên Shopee trước, rồi chọn ở đây.
            </p>
            <div className="scroll">
              <table className="stack">
                <thead>
                  <tr>
                    <th>Chiến dịch</th>
                    {mode === "nang-cao" && (
                      <>
                        <th>
                          Loại hàng <Help text="Ưu tiên lợi nhuận: hệ thống giữ ROAS cao để có lãi. Các loại khác sắp có." />
                        </th>
                        <th>
                          Tối đa một ngày <Help text="Chiến dịch này tiêu tối đa bao nhiêu mỗi ngày. Để trống là không giới hạn." />
                        </th>
                        <th>
                          Tiết kiệm giờ kém <Help text="Giảm chi tiêu ở các giờ chiến dịch này thường ít ra đơn. Cần đủ số liệu theo giờ." />
                        </th>
                      </>
                    )}
                    <th className="r">ROAS / mục tiêu</th>
                    <th className="r">Hệ thống điều chỉnh</th>
                  </tr>
                </thead>
                <tbody>
                  {camps.map((c, i) => (
                    <tr key={c.id}>
                      <td data-l="Chiến dịch">
                        <b>{c.name}</b>
                        <div className="sm mut">
                          Ngân sách {vnd(c.budget)} · hôm nay đã tiêu {vnd(c.spentToday)} · đã chỉnh {c.adjustments} lần
                        </div>
                      </td>
                      {mode === "nang-cao" && (
                        <>
                          <td data-l="Loại hàng">
                            <select className="inp" style={{ width: 170 }} value={c.kind} onChange={(e) => setCamp(i, { kind: e.target.value })} aria-label="Loại hàng">
                              {KINDS.map((k) => (
                                <option key={k.v} value={k.v} disabled={k.off}>
                                  {k.l}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td data-l="Tối đa một ngày">
                            <input className="inp" style={{ width: 140 }} type="number" placeholder="Không bắt buộc" value={c.max} onChange={(e) => setCamp(i, { max: e.target.value })} aria-label="Tối đa một ngày" />
                          </td>
                          <td data-l="Tiết kiệm giờ kém">
                            {i === 0 ? (
                              <span className="sm mut">Chiến dịch cấp shop tự lo</span>
                            ) : (
                              <label className="sm">
                                <input type="checkbox" className="chk" checked={c.saveWeak} disabled={i === 2} onChange={(e) => setCamp(i, { saveWeak: e.target.checked })} /> Bật
                                {i === 2 && <span className="mut" style={{ display: "block" }}>Hệ thống đang đọc dữ liệu để chuẩn bị chức năng này.</span>}
                              </label>
                            )}
                          </td>
                        </>
                      )}
                      <td data-l="ROAS / mục tiêu" className="r num">
                        <b className={c.roas >= c.target ? "up" : "dn"}>{dec(c.roas, 1)}</b>
                        <div className="sm mut">mục tiêu {dec(c.target, 1)}</div>
                      </td>
                      <td data-l="Hệ thống điều chỉnh" className="r">
                        <label className="sw-row">
                          <span className="sm mut">{c.on ? "Đang bật" : "Đang tắt"}</span>
                          <span className="sw">
                            <input
                              type="checkbox"
                              checked={c.on}
                              aria-label={`Tối ưu ${c.name}`}
                              onChange={(e) => {
                                setCamp(i, { on: e.target.checked });
                                add("Đổi cài đặt", `${e.target.checked ? "Bật" : "Tắt"} tối ưu “${c.name}”`);
                              }}
                            />
                            <span />
                          </span>
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="sm mut" style={{ marginBottom: 0 }}>
              Shopee giới hạn số lần sửa ngân sách, ROAS mỗi ngày trên từng sản phẩm quảng cáo, nên hệ thống đếm số lần đã chỉnh và dừng trước khi chạm giới hạn.
              Chiến dịch bị sửa ngoài ShopOps thì hệ thống tạm ngừng chỉnh 1 tiếng rồi chỉnh tiếp từ số mới.
            </p>
          </div>

          {mode === "nang-cao" && (
            <>
              <div className="card">
                <label className="radio-row">
                  <input type="checkbox" className="chk" checked={night} onChange={(e) => setNight(e.target.checked)} />
                  <span>
                    <b>Giảm chi tiêu ban đêm</b>
                    <span className="sm mut" style={{ display: "block" }}>Từ 2h tới 6h sáng ít người mua, hệ thống giảm chi tiêu trong khung giờ này.</span>
                  </span>
                </label>
              </div>
              <div className="card" style={{ opacity: 0.6 }}>
                <label className="radio-row">
                  <input type="checkbox" className="chk" disabled />
                  <span>
                    <b>Đẩy mạnh doanh số ngày sale</b> <span className="tag t-warn">Chưa mở</span>
                    <span className="sm mut" style={{ display: "block" }}>
                      Ngày sale, hệ thống dồn ngân sách vào các chiến dịch ưu tiên lợi nhuận đang ra đơn tốt. Chi phí cao hơn ngày thường, ROAS cả shop vẫn giữ trong mức bạn đặt.
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}

          <div className="actions" style={{ marginBottom: 16 }}>
            <button className="btn p" onClick={save}>
              Lưu và chạy theo cài đặt này
            </button>
            {saved && <span className="up sm" style={{ alignSelf: "center" }}>Đã lưu. Shop đang chạy theo {MODES.find((m) => m.id === running)?.title.toLowerCase()}.</span>}
          </div>
        </>
      )}

      <div className="card">
        <h2>Nhật ký chỉnh</h2>
        <div className="range" style={{ marginBottom: 8 }}>
          {SOURCES.map((s) => (
            <button key={s} className={src === s ? "btn on" : "btn"} onClick={() => setSrc(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="rows">
          {shown.length === 0 && <div className="mut">Chưa có lần chỉnh nào.</div>}
          {shown.map((l, i) => (
            <div key={i} style={{ justifyContent: "flex-start", alignItems: "start" }}>
              <span className="num mut" style={{ width: 44, flex: "none" }}>
                {l.time}
              </span>
              <span>
                <b>{l.action}</b> {l.detail} <span className="sm mut">· {l.source}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
