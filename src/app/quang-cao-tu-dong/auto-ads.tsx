"use client";

import { useState } from "react";
import { dec, vnd } from "@/lib/format";

export interface CampaignSetting {
  id: string;
  name: string;
  budget: number;
  spentToday: number;
  roas: number;
  on: boolean;
}

const RULES = [
  "Tự tăng ngân sách khi sắp hết mà ROAS đạt",
  "Đưa ngân sách về mức khởi điểm lúc 0h",
  "Nâng ROAS mục tiêu ở giờ bán kém",
  "Giảm chi tiêu ban đêm (2h–6h)",
  "Báo khi tiêu tiền mà chưa ra đơn",
];

const MODES = [
  { id: "co-ban", title: "Cài đặt cơ bản", desc: "Chỉnh các chiến dịch đang bật tối ưu để ROAS chung tiến về mục tiêu." },
  { id: "nang-cao", title: "Cài đặt nâng cao", desc: "Thêm trần ngân sách ngày hoặc tháng và mức tối đa mỗi chiến dịch." },
  { id: "tat", title: "Không chạy tự động", desc: "Giữ cài đặt, không chỉnh chiến dịch nào." },
];

const hhmm = () => new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

export function AutoAds({ campaigns, roas30 }: { campaigns: CampaignSetting[]; roas30: number | null }) {
  const [mode, setMode] = useState("co-ban");
  const [target, setTarget] = useState("8");
  const [rules, setRules] = useState(RULES.map(() => true));
  const [camps, setCamps] = useState(campaigns);
  const [proposal, setProposal] = useState<string | null>(campaigns[0]?.name ?? null);
  const [log, setLog] = useState<[string, string, string][]>([
    ["00:00", "Đưa 3 chiến dịch về ngân sách khởi điểm", "Hệ thống"],
    ["16:05", `Nâng ROAS “${campaigns[1]?.name ?? ""}” lên 9,2 (giờ bán kém)`, "Hệ thống"],
  ]);
  const add = (t: string) => setLog((l) => [[hhmm(), t, "Bạn"], ...l]);

  return (
    <>
      {proposal && (
        <div className="card" style={{ borderColor: "var(--acc)" }}>
          <h2>Chờ duyệt: đề nghị tăng ngân sách</h2>
          <p className="sm" style={{ marginTop: -4 }}>
            “{proposal}” đã tiêu hết ngân sách ngày nhưng ROAS chưa đạt mục tiêu. Hệ thống đề nghị tăng thêm để không bỏ lỡ đơn buổi tối.
          </p>
          <div className="actions">
            {["Tăng 20%", "Tăng 30%"].map((a) => (
              <button
                key={a}
                className="btn p"
                onClick={() => {
                  add(`Duyệt ${a.toLowerCase()} ngân sách “${proposal}”`);
                  setProposal(null);
                }}
              >
                {a}
              </button>
            ))}
            <button
              className="btn"
              onClick={() => {
                add(`Không tăng ngân sách “${proposal}”`);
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
        <div className="modes">
          {MODES.map((m) => (
            <label key={m.id} className="mode">
              <input
                type="radio"
                name="mode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => {
                  setMode(m.id);
                  add(`Đổi kiểu chạy: ${m.title}`);
                }}
              />
              <div>
                <b>{m.title}</b>
                <div className="sm mut">{m.desc}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="g2">
        <div className="card">
          <h2>ROAS mục tiêu</h2>
          <input
            className="inp"
            type="number"
            step="0.1"
            min="1"
            inputMode="decimal"
            value={target}
            aria-label="ROAS mục tiêu"
            onChange={(e) => setTarget(e.target.value)}
            onBlur={() => add(`Đổi ROAS mục tiêu thành ${target}`)}
          />
          <p className="sm mut">ROAS quảng cáo 30 ngày của shop: {roas30 == null ? "—" : dec(roas30, 2)}</p>

          {mode === "nang-cao" && (
            <>
              <h2 style={{ marginTop: 14 }}>Giới hạn ngân sách</h2>
              <div className="rows">
                <div>
                  <label htmlFor="cap-day">Trần chi tiêu cả shop mỗi ngày (đ)</label>
                  <input id="cap-day" className="inp" type="number" defaultValue={1_200_000} inputMode="numeric" />
                </div>
                <div>
                  <label htmlFor="cap-camp">Tối đa một chiến dịch mỗi ngày (đ)</label>
                  <input id="cap-camp" className="inp" type="number" defaultValue={600_000} inputMode="numeric" />
                </div>
              </div>
            </>
          )}

          <h2 style={{ marginTop: 14 }}>Luật chạy</h2>
          {RULES.map((r, i) => (
            <div key={r} className="row">
              <span>{r}</span>
              <label className="sw">
                <input
                  type="checkbox"
                  checked={rules[i]}
                  aria-label={r}
                  onChange={(e) => {
                    setRules((x) => x.map((v, j) => (j === i ? e.target.checked : v)));
                    add(`${e.target.checked ? "Bật" : "Tắt"}: ${r}`);
                  }}
                />
                <span />
              </label>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="top" style={{ marginBottom: 6 }}>
            <h2 style={{ margin: 0 }}>Tối ưu từng chiến dịch</h2>
            <button
              className="btn"
              onClick={() => {
                setCamps((c) => c.map((x) => ({ ...x, on: false })));
                add("Tắt tối ưu tất cả chiến dịch");
              }}
            >
              Tắt tất cả
            </button>
          </div>
          {camps.map((c, i) => {
            const ok = Math.round(c.roas * 100) / 100 >= Number(target || 0);
            return (
              <div key={c.id} className="row">
                <div>
                  <b>{c.name}</b>
                  <div className="sm mut">
                    Hôm nay {vnd(c.spentToday)} / {vnd(c.budget)} · ROAS {dec(c.roas, 2)}{" "}
                    <span className={`tag ${ok ? "t-ok" : "t-warn"}`}>{ok ? "Đạt mục tiêu" : "Dưới mục tiêu"}</span>
                  </div>
                </div>
                <label className="sw">
                  <input
                    type="checkbox"
                    checked={c.on}
                    aria-label={`Tối ưu ${c.name}`}
                    onChange={(e) => {
                      setCamps((cs) => cs.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)));
                      add(`${e.target.checked ? "Bật" : "Tắt"} tối ưu “${c.name}”`);
                    }}
                  />
                  <span />
                </label>
              </div>
            );
          })}

          <h2 style={{ marginTop: 16 }}>Nhật ký chỉnh</h2>
          <ul className="sm" style={{ paddingLeft: 18, margin: 0 }}>
            {log.map(([t, s, who], i) => (
              <li key={i}>
                <span className="num mut">{t}</span> {s} <span className="mut">· {who}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
