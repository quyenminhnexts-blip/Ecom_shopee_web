import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { CumulativeChart, DailyChart } from "@/components/charts";
import { campaignTable, change, computeMetrics, cumulativeByHour, dailySeries } from "@/lib/metrics";
import { dec, delta, money, pct, roas, vnd } from "@/lib/format";
import { PRESETS, parseRange, toTimeRange, type DashboardRange } from "@/lib/range";
import { getShopDataSource } from "@/lib/shopee";
import { addDays, formatVnTime, vnDateKey, vnHour } from "@/lib/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="mut">Đang tải số liệu…</p>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await io();
  const now = new Date();
  const range = parseRange(params, now);
  const source = getShopDataSource();

  // Kỳ trước: lùi đúng số ngày của kỳ này, và cắt ở cùng thời điểm (hôm nay tới 15h ↔ hôm qua tới 15h).
  const cur = toTimeRange(range.fromKey, range.toKey);
  const shiftMs = range.days.length * 86_400_000;
  const prev = { from: new Date(cur.from.getTime() - shiftMs), to: new Date(Math.min(cur.to.getTime(), now.getTime()) - shiftMs) };
  const isToday = range.preset === "hom-nay";
  const yesterday = toTimeRange(addDays(range.fromKey, -1), addDays(range.fromKey, -1));

  let data;
  try {
    const [shop, orders, ads, prevOrders, prevAds, yOrders] = await Promise.all([
      source.getShopInfo(),
      source.getOrders(cur),
      source.getAdDailyPerformance(cur),
      source.getOrders(prev),
      source.getAdDailyPerformance(prev),
      isToday ? source.getOrders(yesterday) : Promise.resolve([]),
    ]);
    data = { shop, orders, ads, prevOrders, prevAds, yOrders };
  } catch (e) {
    return (
      <div className="card">
        <h2>Không lấy được số liệu</h2>
        <p className="mut">{e instanceof Error ? e.message : String(e)}</p>
        <p className="sm mut">
          Kiểm tra cấu hình ở trang <Link href="/ket-noi">Kết nối shop</Link>.
        </p>
      </div>
    );
  }

  const m = computeMetrics(data.orders, data.ads);
  const p = computeMetrics(data.prevOrders, data.prevAds);
  const camps = campaignTable(data.ads);
  const budget = data.ads.reduce((s, a) => s + (a.dailyBudget ?? 0), 0);

  return (
    <>
      {data.shop.source === "mock" && (
        <div className="note">
          Đang dùng <b>dữ liệu mẫu</b>. Số thật sẽ hiện khi có Partner ID/Key của Shopee Open Platform và đổi <code>SHOPEE_MODE</code>.
        </div>
      )}
      <div className="top">
        <div>
          <h1>{data.shop.name}</h1>
          <div className="mut sm">
            {range.label} · so với {range.days.length === 1 ? "ngày trước" : `${range.days.length} ngày trước đó`} · cập nhật {formatVnTime(now)}
          </div>
        </div>
        <RangePicker range={range} />
      </div>

      <div className="kpis">
        <Kpi label="Doanh số (GMV)" value={money(m.grossSales)} sub={`${m.orderCount} đơn`} d={change(m.grossSales, p.grossSales)} />
        <Kpi
          label="Doanh thu thuần"
          value={money(m.netRevenue)}
          sub={`trừ ${m.cancelledCount} huỷ, ${m.returnedCount} hoàn`}
          d={change(m.netRevenue, p.netRevenue)}
          highlight
        />
        <Kpi label="Chi phí quảng cáo" value={money(m.adSpend)} d={change(m.adSpend, p.adSpend)} upIsBad />
        <Kpi label="% chi phí QC / DT thuần" value={pct(m.adCostRatio)} sub={`kỳ trước ${pct(p.adCostRatio)}`} d={change(m.adCostRatio, p.adCostRatio)} upIsBad />
        <Kpi label="ROAS theo GMV Shopee" value={roas(m.roasGmv)} sub={`doanh số QC ${money(m.adGmv)}`} d={change(m.roasGmv, p.roasGmv)} />
        <Kpi label="ROAS theo DT thuần" value={roas(m.roasNet)} sub={`kỳ trước ${roas(p.roasNet)}`} d={change(m.roasNet, p.roasNet)} />
      </div>

      <div className="side">
        <div>
          <div className="card">
            {isToday ? (
              <>
                <h2>Doanh số cộng dồn hôm nay</h2>
                <div className="chart-wrap"><CumulativeChart today={cumulativeByHour(data.orders)} yesterday={cumulativeByHour(data.yOrders)} currentHour={vnHour(now)} /></div>
                <div className="legend">
                  <span><i style={{ background: "var(--acc)" }} />Hôm nay</span>
                  <span><i style={{ background: "var(--mut)" }} />Hôm qua (nét đứt)</span>
                </div>
              </>
            ) : (
              <>
                <h2>Doanh thu thuần và chi phí quảng cáo theo ngày</h2>
                <div className="chart-wrap"><DailyChart points={dailySeries(range.days, data.orders, data.ads)} /></div>
                <div className="legend">
                  <span><i style={{ background: "var(--acc)" }} />Doanh thu thuần</span>
                  <span><i style={{ background: "var(--s2)" }} />Chi phí quảng cáo</span>
                </div>
              </>
            )}
          </div>

          <div className="card">
            <h2>Quảng cáo theo chiến dịch</h2>
            <div className="scroll">
              <table className="camp">
                <thead>
                  <tr>
                    <th>Chiến dịch</th>
                    <th className="r">Chi phí</th>
                    <th className="r">Doanh số QC</th>
                    <th className="r">Đơn</th>
                    <th className="r">ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {camps.length === 0 && (
                    <tr>
                      <td colSpan={5} className="mut">Chưa có chi phí quảng cáo trong kỳ này.</td>
                    </tr>
                  )}
                  {camps.map((c) => (
                    <tr key={c.campaignId}>
                      <td>
                        <b>{c.campaignName}</b>
                        <div className="sm mut">
                          {c.clicks.toLocaleString("vi-VN")} lượt nhấp · {c.impressions.toLocaleString("vi-VN")} lượt hiển thị
                        </div>
                      </td>
                      <td className="r num" data-l="Chi phí">{vnd(c.expense)}</td>
                      <td className="r num" data-l="Doanh số QC">{vnd(c.gmv)}</td>
                      <td className="r num" data-l="Đơn">{c.orders}</td>
                      <td className="r num" data-l="ROAS">
                        <b>{roas(c.roas)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          {isToday && budget > 0 && (
            <div className="card">
              <h2>Ngân sách quảng cáo hôm nay</h2>
              <div className="num">
                Đã tiêu <b>{vnd(m.adSpend)}</b> / {vnd(budget)}
              </div>
              <div className="meter">
                <b style={{ width: `${Math.min(100, (m.adSpend / budget) * 100)}%` }} />
              </div>
              <div className="sm mut">{dec((m.adSpend / budget) * 100, 0)}% tổng ngân sách ngày</div>
            </div>
          )}
          <div className="card">
            <h2>Doanh thu mất ở đâu</h2>
            <div className="num" style={{ fontSize: 22, fontWeight: 700 }}>
              {money(m.cancelledAmount + m.returnedAmount)}{" "}
              <span className="sm mut" style={{ fontWeight: 400 }}>
                bằng {pct(m.grossSales ? (m.cancelledAmount + m.returnedAmount) / m.grossSales : null)} doanh số
              </span>
            </div>
            <div className="rows" style={{ marginTop: 8 }}>
              <div>
                <span>Đơn huỷ · {m.cancelledCount} đơn</span>
                <b className="num">{money(m.cancelledAmount)}</b>
              </div>
              <div>
                <span>Hoàn, trả hàng · {m.returnedCount} đơn</span>
                <b className="num">{money(m.returnedAmount)}</b>
              </div>
            </div>
          </div>
          <div className="card sm mut">
            <b style={{ color: "var(--ink)" }}>Cách tính</b>
            <p style={{ margin: "6px 0 0" }}>
              Doanh thu thuần = doanh số trừ đơn huỷ và đơn hoàn. ROAS theo GMV Shopee = doanh số quảng cáo Shopee ghi nhận ÷ chi phí. ROAS theo doanh
              thu thuần = doanh thu thuần cả shop ÷ chi phí quảng cáo.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

function Kpi(props: { label: string; value: string; sub?: string; d: number | null; upIsBad?: boolean; highlight?: boolean }) {
  const good = props.d == null || props.d === 0 ? null : props.d > 0 !== !!props.upIsBad;
  return (
    <div className={props.highlight ? "k hl" : "k"}>
      <div className="l">{props.label}</div>
      <div className="v num">{props.value}</div>
      <div className="d">
        {props.d != null && <span className={good == null ? "" : good ? "up" : "dn"}>{delta(props.d)} </span>}
        {props.sub}
      </div>
    </div>
  );
}

function RangePicker({ range }: { range: DashboardRange }) {
  const today = vnDateKey(new Date());
  return (
    <div className="range">
      {PRESETS.map((p) => (
        <Link key={p.id} href={p.id === "hom-nay" ? "/" : `/?k=${p.id}`} className={range.preset === p.id ? "btn on" : "btn"}>
          {p.label}
        </Link>
      ))}
      <form action="/" aria-label="Chọn khoảng ngày">
        <input type="date" name="tu" defaultValue={range.fromKey} max={today} aria-label="Từ ngày" />
        <input type="date" name="den" defaultValue={range.toKey} max={today} aria-label="Đến ngày" />
        <button className={range.preset === "tuy-chon" ? "btn on" : "btn"}>Xem</button>
      </form>
    </div>
  );
}
