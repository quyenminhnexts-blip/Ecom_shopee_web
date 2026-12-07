"use client";

import { useState } from "react";
import { dec, pct, vnd } from "@/lib/format";
import { DEFAULT_RULES, FEE_RATE, MODES, floorRoas, monthPace, productRoas, type Mode, type MonthGoal } from "@/lib/goals";
import type { GoalsData } from "@/lib/goals-data";

const monthLabel = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const num = (s: string) => Number(s.replace(/\D/g, "")) || 0;
const fmt = (n: number) => (n ? n.toLocaleString("vi-VN") : "");
const r1 = (x: number | null) => (x === null ? "—" : dec(x, 1));

type CostEntry = { from: string; cost: number };

export function GoalsApp({ data }: { data: GoalsData }) {
  const { month, nextMonth } = data;
  const [goalMonth, setGoalMonth] = useState(month);
  const [goals, setGoals] = useState<Record<string, MonthGoal>>({
    [month]: { month, netRevenue: 130_000_000, maxAdCost: 0.2, keepProfit: 0.15 },
    [nextMonth]: { month: nextMonth, netRevenue: 160_000_000, maxAdCost: 0.2, keepProfit: 0.15 },
    ...data.saved.goals,
  });
  const [costs, setCosts] = useState<Record<string, CostEntry[]>>(
    Object.fromEntries(data.products.map((p) => [p.name, data.saved.costs[p.name]?.length ? data.saved.costs[p.name] : [{ from: "2026-01", cost: p.cost }]])),
  );
  const [costFrom, setCostFrom] = useState(month);
  const [modes, setModes] = useState<Record<string, Mode>>(Object.fromEntries(data.products.map((p) => [p.name, data.saved.modes[p.name] ?? ("giu-lai" as Mode)])));
  const [toast, setToast] = useState<string | null>(null);

  const g = goals[goalMonth];
  const setGoal = (patch: Partial<MonthGoal>) => setGoals((all) => ({ ...all, [goalMonth]: { ...all[goalMonth], ...patch } }));
  const current = goals[month];
  const pace = monthPace(current, data.done, data.dayOfMonth, data.daysInMonth);

  /** Giá vốn đang áp cho một tháng: mục mới nhất có "từ tháng" ≤ tháng đó. */
  const costAt = (name: string, m: string) => [...costs[name]].filter((c) => c.from <= m).sort((a, b) => b.from.localeCompare(a.from))[0]?.cost ?? 0;
  const setCost = (name: string, cost: number) =>
    setCosts((all) => ({ ...all, [name]: [...all[name].filter((c) => c.from !== costFrom), { from: costFrom, cost }].sort((a, b) => a.from.localeCompare(b.from)) }));

  const say = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  /** Gửi lên máy chủ để lưu vào Supabase. Chưa cấu hình Supabase thì chỉ báo là bản dùng thử. */
  const save = async (what: string, body: object) => {
    if (!data.canSave) return say(`Đã lưu ${what}. Bản dùng thử chưa lưu thật, tải lại trang sẽ về số mẫu.`);
    try {
      const res = await fetch("/api/muc-tieu", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const r = (await res.json()) as { ok: boolean; error?: string };
      say(r.ok ? `Đã lưu ${what}.` : `Chưa lưu được: ${r.error ?? "lỗi không rõ"}`);
    } catch {
      say("Chưa lưu được: mất kết nối tới máy chủ.");
    }
  };

  return (
    <>
      <div className="card">
        <h2>Tiến độ tháng {monthLabel(month)}</h2>
        <p className="sm mut" style={{ marginTop: -6 }}>
          Ngày {data.dayOfMonth}/{data.daysInMonth}. So số đã đạt từ đầu tháng với mục tiêu bạn đặt bên dưới.
        </p>
        <div className="kpis">
          <div className="k hl">
            <div className="l">Doanh thu thuần đã đạt</div>
            <div className="v">{vnd(data.done.netRevenue)}</div>
            <div className="d">
              {pct(pace.revenuePct)} mục tiêu · dự kiến cả tháng {vnd(pace.projected)}
            </div>
          </div>
          <div className="k">
            <div className="l">Nhịp so với mục tiêu</div>
            <div className="v">{pct(pace.revenuePace)}</div>
            <div className="d">
              <span className={`tag ${pace.revenuePace >= 1 ? "t-ok" : pace.revenuePace >= 0.9 ? "t-warn" : "t-bad"}`}>
                {pace.revenuePace >= 1 ? "Đúng nhịp" : pace.revenuePace >= 0.9 ? "Hơi chậm" : "Chậm"}
              </span>
            </div>
          </div>
          <div className="k">
            <div className="l">Chi phí quảng cáo / doanh thu</div>
            <div className="v">
              {pace.adCostRatio === null ? "—" : pct(pace.adCostRatio)}{" "}
              {pace.adCostRatio !== null && pace.adCostRatio > current.maxAdCost && <span className="tag t-bad">Vượt trần</span>}
            </div>
            <div className="d">
              trần {pct(current.maxAdCost)} · đã chi {vnd(data.done.adSpend)} / {vnd(pace.adBudget)}
            </div>
          </div>
        </div>
        <p className="sm" style={{ margin: 0 }}>
          {pace.suggest === "tang-truong" ? (
            <>
              Doanh thu đang chậm hơn mục tiêu. Hệ thống gợi ý chuyển các sản phẩm chính sang chế độ <b>Tăng trưởng</b>: chấp nhận lãi mỏng hơn để lấy đơn, vẫn
              không bán lỗ.
            </>
          ) : (
            <>
              Doanh thu đang đúng nhịp. Hệ thống giữ chế độ <b>Giữ lãi</b>: chỉ tăng tiền khi ROAS trên mức giữ lãi.
            </>
          )}
        </p>
      </div>

      <div className="card">
        <h2>Mục tiêu tháng</h2>
        <p className="sm mut" style={{ marginTop: -6 }}>
          Bạn đặt cho từng tháng và đổi bất cứ lúc nào. Hệ thống dùng ba con số này để tính ROAS mục tiêu của từng sản phẩm ở bảng dưới.
        </p>
        <div className="radio-row" role="radiogroup" aria-label="Tháng">
          {[month, nextMonth].map((m) => (
            <label key={m}>
              <input type="radio" name="goal-month" checked={goalMonth === m} onChange={() => setGoalMonth(m)} /> Tháng {monthLabel(m)}
              {m === month ? " (tháng này)" : " (tháng sau)"}
            </label>
          ))}
        </div>
        <div className="g2" style={{ marginTop: 12 }}>
          <label>
            <div className="sm">
              <b>Doanh thu thuần muốn đạt</b> (sau huỷ, hoàn)
            </div>
            <input className="inp" style={{ width: "100%" }} inputMode="numeric" value={fmt(g.netRevenue)} onChange={(e) => setGoal({ netRevenue: num(e.target.value) })} />
            <div className="sm mut">đồng / tháng</div>
          </label>
          <label>
            <div className="sm">
              <b>Chi phí quảng cáo tối đa</b>
            </div>
            <input className="inp" style={{ width: "100%" }} type="number" min={1} max={60} value={Math.round(g.maxAdCost * 100)} onChange={(e) => setGoal({ maxAdCost: Number(e.target.value) / 100 })} />
            <div className="sm mut">% doanh thu thuần · tức tối đa {vnd(g.netRevenue * g.maxAdCost)} / tháng</div>
          </label>
          <label>
            <div className="sm">
              <b>Lãi muốn giữ lại</b>
            </div>
            <input className="inp" style={{ width: "100%" }} type="number" min={0} max={60} value={Math.round(g.keepProfit * 100)} onChange={(e) => setGoal({ keepProfit: Number(e.target.value) / 100 })} />
            <div className="sm mut">% doanh thu thuần · tức khoảng {vnd(g.netRevenue * g.keepProfit)} / tháng</div>
          </label>
        </div>
        <div className="actions" style={{ marginTop: 12 }}>
          <button className="btn p" onClick={() => save(`mục tiêu tháng ${monthLabel(goalMonth)}`, { kind: "goal", goal: g })}>
            Lưu mục tiêu
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Giá vốn và ROAS từng sản phẩm · tháng {monthLabel(goalMonth)}</h2>
        <p className="sm mut" style={{ marginTop: -6 }}>
          Cột Hoà vốn và Giữ lãi là ROAS. Nhập giá vốn một sản phẩm, hệ thống trừ phí Shopee và thuế (tạm tính {pct(FEE_RATE)} giá bán) và VAT 8% tiền quảng cáo để ra ROAS hoà vốn. Dưới ROAS
          hoà vốn là bán lỗ. Giá vốn đổi thì chọn tháng áp dụng, các tháng trước giữ số cũ.
        </p>
        <div className="radio-row" role="radiogroup" aria-label="Áp dụng giá vốn từ">
          <span className="sm">Giá vốn sửa ở dưới áp dụng từ:</span>
          {[month, nextMonth].map((m) => (
            <label key={m}>
              <input type="radio" name="cost-from" checked={costFrom === m} onChange={() => setCostFrom(m)} /> tháng {monthLabel(m)}
            </label>
          ))}
        </div>
        <div className="scroll">
          <table className="stack goals-t">
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th className="r">Giá bán</th>
                <th>Giá vốn</th>
                <th className="r">Lãi trước QC</th>
                <th className="r">Hoà vốn</th>
                <th className="r">Giữ lãi</th>
                <th>Chế độ</th>
                <th className="r">ROAS sàn</th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((p) => {
                const cost = costAt(p.name, goalMonth);
                const editing = costAt(p.name, costFrom);
                const r = productRoas(p.price, cost, g);
                const mode = modes[p.name];
                const floor = floorRoas(r, mode);
                const history = costs[p.name];
                return (
                  <tr key={p.name}>
                    <td data-l="Sản phẩm">
                      <b>{p.name}</b>
                      {history.length > 1 && (
                        <div className="sm mut">
                          {history.map((h) => `từ ${monthLabel(h.from)}: ${vnd(h.cost)}`).join(" · ")}
                        </div>
                      )}
                    </td>
                    <td data-l="Giá bán" className="r num">
                      {vnd(p.price)}
                    </td>
                    <td data-l="Giá vốn">
                      <input
                        className="inp"
                        style={{ width: 110 }}
                        inputMode="numeric"
                        value={fmt(editing)}
                        aria-label={`Giá vốn ${p.name}`}
                        onChange={(e) => setCost(p.name, num(e.target.value))}
                      />
                    </td>
                    <td data-l="Lãi trước QC" className="r num">
                      <b className={r.marginBeforeAds > 0 ? undefined : "dn"}>{vnd(r.marginBeforeAds)}</b>
                      <div className="sm mut">{pct(r.marginRate)} giá bán</div>
                    </td>
                    <td data-l="ROAS hoà vốn" className="r num">
                      {r.breakEven === null ? <span className="tag t-bad">Bán là lỗ</span> : <b>{r1(r.breakEven)}</b>}
                    </td>
                    <td data-l="ROAS giữ lãi" className="r num">
                      {r.keepProfit === null ? (
                        <span className="tag t-warn" title={`Lãi trước quảng cáo không đủ ${pct(g.keepProfit)}`}>
                          Không đủ lãi
                        </span>
                      ) : (
                        r1(r.keepProfit)
                      )}
                    </td>
                    <td data-l="Chế độ">
                      <select className="inp" style={{ width: 130 }} value={mode} aria-label={`Chế độ ${p.name}`} onChange={(e) => setModes((all) => ({ ...all, [p.name]: e.target.value as Mode }))}>
                        {MODES.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-l="ROAS sàn" className="r num">
                      <b>{r1(floor)}</b>
                      <div className="sm mut">{MODES.find((m) => m.id === mode)?.floor}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sm mut">
          ROAS sàn là mức thấp nhất hệ thống được hạ khi muốn chiến dịch chạy rộng hơn. ROAS ở đây tính trên doanh thu thuần, không theo số GMV Shopee báo.
        </p>
        <div className="actions">
          <button className="btn p" onClick={() =>
              save("giá vốn và chế độ", {
                kind: "costs",
                costs: Object.entries(costs).flatMap(([name, list]) => list.map((c) => ({ name, from: c.from, cost: c.cost }))),
                modes,
              })
            }>
            Lưu giá vốn
          </button>
        </div>
      </div>

      <div className="g2">
        <div className="card">
          <h2>Ba chế độ</h2>
          <table>
            <thead>
              <tr>
                <th>Chế độ</th>
                <th>Dùng khi</th>
                <th>ROAS sàn</th>
              </tr>
            </thead>
            <tbody>
              {MODES.map((m) => (
                <tr key={m.id}>
                  <td>
                    <b>{m.label}</b>
                  </td>
                  <td className="sm">{m.when}</td>
                  <td className="sm">{m.floor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Luật tự động (số mặc định)</h2>
          <table>
            <tbody>
              {DEFAULT_RULES.map(([when, act]) => (
                <tr key={when}>
                  <td className="sm">{when}</td>
                  <td className="sm">
                    <b>{act}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
