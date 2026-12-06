"use client";

import { useState } from "react";
import { FEE_ASSUMPTIONS, profitBreakdown, type ProfitInput } from "@/lib/analytics";
import { dec, money, pct, vnd } from "@/lib/format";

/** Tab Lãi lỗ: doanh thu thuần → các nhóm chi phí → lợi nhuận. Giá vốn và tuỳ chọn thuế sửa được tại chỗ. */
export function ProfitPanel({ input, initialCosts }: { input: ProfitInput; initialCosts: Record<string, number> }) {
  const [costs, setCosts] = useState(initialCosts);
  const [adVat, setAdVat] = useState(true);
  const [household, setHousehold] = useState(true);
  const opts = { adVat, household };
  const cogsOf = (units: Record<string, number>) => Object.entries(units).reduce((s, [n, q]) => s + (costs[n] ?? 0) * q, 0);
  const cogs = input.products.reduce((s, p) => s + (costs[p.name] ?? 0) * p.quantity, 0);
  const b = profitBreakdown({ netRevenue: input.netRevenue, adSpend: input.adSpend, cogs }, opts);
  const roasNow = input.adSpend ? input.netRevenue / input.adSpend : null;
  const costRows: [string, number, string][] = [
    ["Phí Shopee", b.shopeeFees, `cố định ${pct(FEE_ASSUMPTIONS.fixed, 0)} + thanh toán ${pct(FEE_ASSUMPTIONS.payment, 0)} + dịch vụ ${pct(FEE_ASSUMPTIONS.service, 0)} (giả định)`],
    ["Marketing", b.marketing, adVat ? "chi phí quảng cáo + VAT 8%" : "chi phí quảng cáo"],
    ["Thuế Shopee khấu trừ", b.tax, household ? "hộ kinh doanh 1,5% doanh thu" : "không áp dụng"],
    ["Giá vốn", b.cogs, "theo giá vốn bạn nhập bên dưới"],
  ];
  const totalCost = costRows.reduce((s, r) => s + r[1], 0);
  const colors = ["var(--s2)", "var(--acc)", "var(--warn)", "var(--ink)"];

  return (
    <>
      <div className="kpis">
        <div className="k">
          <div className="l">Doanh thu thuần</div>
          <div className="v num">{money(input.netRevenue)}</div>
          <div className="d">đã bỏ huỷ, hoàn</div>
        </div>
        <div className="k">
          <div className="l">Tổng chi phí</div>
          <div className="v num">{money(totalCost)}</div>
          <div className="d">{pct(input.netRevenue ? totalCost / input.netRevenue : null)} doanh thu</div>
        </div>
        <div className="k hl">
          <div className="l">Lợi nhuận</div>
          <div className={`v num ${b.profit < 0 ? "dn" : ""}`}>{money(b.profit)}</div>
          <div className="d">biên {pct(b.margin)}</div>
        </div>
        <div className="k">
          <div className="l">ROAS hoà vốn</div>
          <div className="v num">{b.breakEvenRoas == null ? "—" : dec(b.breakEvenRoas, 2)}</div>
          <div className="d">
            ROAS hiện tại (theo DT thuần) {roasNow == null ? "—" : dec(roasNow, 2)}{" "}
            {b.breakEvenRoas != null && roasNow != null && <span className={roasNow >= b.breakEvenRoas ? "up" : "dn"}>{roasNow >= b.breakEvenRoas ? "· đang lãi" : "· đang lỗ"}</span>}
          </div>
        </div>
      </div>

      <div className="g2">
        <div className="card">
          <h2>Từ doanh thu tới lợi nhuận</h2>
          <div className="rows">
            <div>
              <b>Doanh thu thuần</b>
              <b className="num">{vnd(input.netRevenue)}</b>
            </div>
            {costRows.map(([l, v, d]) => (
              <div key={l}>
                <span>
                  − {l}
                  <div className="sm mut">{d}</div>
                </span>
                <span className="num">{vnd(v)}</span>
              </div>
            ))}
            <div>
              <b>= Lợi nhuận</b>
              <b className={`num ${b.profit < 0 ? "dn" : "up"}`}>{vnd(b.profit)}</b>
            </div>
          </div>
          <div className="radio-row" style={{ marginTop: 8 }}>
            <label className="radio-row">
              <input type="checkbox" className="chk" checked={adVat} onChange={(e) => setAdVat(e.target.checked)} /> Cộng VAT 8% vào chi phí quảng cáo
            </label>
          </div>
          <label className="radio-row">
            <input type="checkbox" className="chk" checked={household} onChange={(e) => setHousehold(e.target.checked)} /> Shop là hộ kinh doanh (Shopee khấu trừ thuế 1,5%)
          </label>
        </div>

        <div className="card">
          <h2>Cơ cấu chi phí</h2>
          <div className="stackbar" role="img" aria-label="Cơ cấu chi phí">
            {costRows.map(([l, v], i) => (
              <b key={l} style={{ width: `${totalCost ? (v / totalCost) * 100 : 0}%`, background: colors[i] }} title={`${l}: ${money(v)}`} />
            ))}
          </div>
          {costRows.map(([l, v], i) => (
            <div key={l} className="hbar">
              <span>
                <i className="cdot" style={{ background: colors[i], marginRight: 8 }} />
                {l}
              </span>
              <b className="num">
                {pct(totalCost ? v / totalCost : null, 0)} · {money(v)}
              </b>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Lãi từng sản phẩm (trước quảng cáo)</h2>
        <p className="sm mut" style={{ marginTop: -6 }}>
          Sửa giá vốn ngay trong bảng. Bản thật cho nhập giá vốn theo phân loại, theo tháng (áp từ tháng đó trở đi) hoặc nhập file Excel.
        </p>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th className="r">Đã bán</th>
                <th className="r">Doanh thu</th>
                <th className="r">Giá vốn / cái</th>
                <th className="r">Lãi trước QC</th>
                <th className="r">Biên</th>
              </tr>
            </thead>
            <tbody>
              {input.products.map((p) => {
                const pb = profitBreakdown({ netRevenue: p.revenue, adSpend: 0, cogs: (costs[p.name] ?? 0) * p.quantity }, opts);
                return (
                  <tr key={p.name}>
                    <td data-l="Sản phẩm">
                      <b>{p.name}</b>
                    </td>
                    <td data-l="Đã bán" className="r num">{p.quantity}</td>
                    <td data-l="Doanh thu" className="r num">{vnd(p.revenue)}</td>
                    <td data-l="Giá vốn / cái" className="r">
                      <input
                        className="inp"
                        style={{ width: 120, textAlign: "right" }}
                        type="number"
                        step={1000}
                        value={costs[p.name] ?? 0}
                        aria-label={`Giá vốn ${p.name}`}
                        onChange={(e) => setCosts({ ...costs, [p.name]: Number(e.target.value) })}
                      />
                    </td>
                    <td data-l="Lãi trước QC" className={`r num ${pb.profit < 0 ? "dn" : ""}`}>{vnd(pb.profit)}</td>
                    <td data-l="Biên" className="r num">{pct(pb.margin)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2>Lợi nhuận theo tháng</h2>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Tháng</th>
                <th className="r">Doanh thu thuần</th>
                <th className="r">Chi phí QC</th>
                <th className="r">Lợi nhuận</th>
                <th className="r">Biên</th>
              </tr>
            </thead>
            <tbody>
              {input.months.map((mo) => {
                const mb = profitBreakdown({ netRevenue: mo.netRevenue, adSpend: mo.adSpend, cogs: cogsOf(mo.units) }, opts);
                return (
                  <tr key={mo.month}>
                    <td data-l="Tháng" className="num">
                      {mo.month.slice(5)}/{mo.month.slice(0, 4)}
                    </td>
                    <td data-l="Doanh thu thuần" className="r num">{money(mo.netRevenue)}</td>
                    <td data-l="Chi phí QC" className="r num">{money(mo.adSpend)}</td>
                    <td data-l="Lợi nhuận" className={`r num ${mb.profit < 0 ? "dn" : "up"}`}>
                      <b>{money(mb.profit)}</b>
                    </td>
                    <td data-l="Biên" className="r num">{pct(mb.margin)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sm mut" style={{ marginBottom: 0 }}>
          Lãi lỗ dùng số tạm tính; khi đơn được Shopee chốt tiền, hệ thống thay bằng số quyết toán thật (phí, trợ giá Shopee, PiShip).
        </p>
      </div>
    </>
  );
}
