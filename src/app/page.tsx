import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { CumulativeChart, DailyChart } from "@/components/charts";
import { campaignTable, change, computeMetrics, cumulativeByHour, dailySeries, type CampaignRow } from "@/lib/metrics";
import { dec, money, pct, roas, vnd } from "@/lib/format";
import { Kpi } from "@/components/kpi";
import { LoadError } from "@/components/load-error";
import { loadPeriods } from "@/lib/load";
import { PRESETS, parseRange, toTimeRange, type DashboardRange } from "@/lib/range";
import { getShopDataSource } from "@/lib/shopee";
import { CAMPAIGN_AUTO, SHOP_PERFORMANCE, SHOP_ROAS_TARGET, TODAY_LOG, TODO_LIST } from "@/lib/mock/shop-ops";
import { addDays, formatVnTime, vnDateKey, vnHour, vnStartOfDay } from "@/lib/time";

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
  const isToday = range.preset === "hom-nay";
  const today = vnDateKey(now);

  let data;
  try {
    const src = getShopDataSource();
    const yKey = addDays(range.fromKey, -1);
    const week = toTimeRange(addDays(today, -6), today);
    const [p, yOrders, wOrders, wAds] = await Promise.all([
      loadPeriods(range, now),
      isToday ? src.getOrders(toTimeRange(yKey, yKey)) : Promise.resolve([]),
      src.getOrders(week),
      src.getAdDailyPerformance(week),
    ]);
    data = { ...p, yOrders, wOrders, wAds };
  } catch (e) {
    return <LoadError error={e} />;
  }

  const m = computeMetrics(data.orders, data.ads);
  const p = computeMetrics(data.prevOrders, data.prevAds);
  const w = computeMetrics(data.wOrders, data.wAds);
  const camps = campaignTable(data.ads);
  const budget = data.ads.reduce((s, a) => s + (a.dailyBudget ?? 0), 0);
  const hoursGone = Math.max((now.getTime() - vnStartOfDay(today).getTime()) / 3_600_000, 0.5);
  const projected = (m.adSpend / hoursGone) * 24 * 0.9;
  const raised = TODAY_LOG.filter((l) => l.action === "Tăng ngân sách" && l.source === "Hệ thống tự động").length;
  const roasMoves = TODAY_LOG.filter((l) => l.action === "Đổi ROAS mục tiêu").length;
  const onCount = Object.values(CAMPAIGN_AUTO).filter((c) => c.on).length;
  const ddmm = (k: string) => k.split("-").reverse().slice(0, 2).join("/");

  return (
    <>
      {data.shop.source === "mock" && (
        <div className="note">
          Đang dùng <b>dữ liệu mẫu</b>. Số thật sẽ hiện khi nối được Shopee.
        </div>
      )}
      <section className="hero">
        <div className="top">
          <div>
            {m.roasGmv != null && (
              <span className={Math.round(m.roasGmv * 10) / 10 >= SHOP_ROAS_TARGET ? "hero-pill" : "hero-pill warn"}>
                <i /> {Math.round(m.roasGmv * 10) / 10 >= SHOP_ROAS_TARGET ? "ROAS đạt mục tiêu" : "ROAS dưới mục tiêu"} {SHOP_ROAS_TARGET}
              </span>
            )}
            <h1>{data.shop.name}</h1>
            <div className="mut sm">
              {range.label} · so với {range.days.length === 1 ? "ngày trước (cùng giờ)" : `${range.days.length} ngày trước đó`} · cập nhật {formatVnTime(now)}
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
        <Kpi label="Chi phí quảng cáo" value={money(m.adSpend)} sub={`kỳ trước ${money(p.adSpend)}`} d={change(m.adSpend, p.adSpend)} upIsBad />
        <Kpi label="% chi phí QC / DT thuần" value={pct(m.adCostRatio)} sub={`7 ngày: ${pct(w.adCostRatio)}`} d={change(m.adCostRatio, p.adCostRatio)} upIsBad />
        <Kpi label="ROAS theo GMV Shopee" value={roas(m.roasGmv)} sub={`mục tiêu ${SHOP_ROAS_TARGET}`} d={change(m.roasGmv, p.roasGmv)} />
        <Kpi label="ROAS theo DT thuần" value={roas(m.roasNet)} sub={`kỳ trước ${roas(p.roasNet)}`} d={change(m.roasNet, p.roasNet)} />
      </div>
      </section>

      <div className="side">
        <div>
          <div className="card">
            {isToday ? (
              <>
                <h2>Doanh số cộng dồn hôm nay</h2>
                <div className="chart-wrap">
                  <CumulativeChart today={cumulativeByHour(data.orders)} yesterday={cumulativeByHour(data.yOrders)} currentHour={vnHour(now)} />
                </div>
                <div className="legend">
                  <span><i style={{ background: "var(--acc)" }} />Hôm nay</span>
                  <span><i style={{ background: "var(--mut)" }} />Hôm qua (nét đứt)</span>
                </div>
              </>
            ) : (
              <>
                <h2>Doanh thu thuần và chi phí quảng cáo theo ngày</h2>
                <div className="chart-wrap">
                  <DailyChart points={dailySeries(range.days, data.orders, data.ads)} />
                </div>
                <div className="legend">
                  <span><i style={{ background: "var(--acc)" }} />Doanh thu thuần</span>
                  <span><i style={{ background: "var(--s2)" }} />Chi phí quảng cáo</span>
                </div>
              </>
            )}
          </div>

          <div className="card">
            <div className="top" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>Danh sách cần làm</h2>
              <span className="sm mut">Cập nhật lúc {formatVnTime(now)}</span>
            </div>
            <div className="todo">
              {TODO_LIST.map((t) => (
                <div key={t.label} className={t.hot && t.value ? "hot" : undefined}>
                  <b>{t.value}</b>
                  <span>{t.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Hệ thống đã làm hôm nay</h2>
            <p style={{ margin: "0 0 6px" }}>
              Hôm nay hệ thống đã tăng ngân sách {raised} lần, chỉnh ROAS {roasMoves} lần.
            </p>
            <details>
              <summary className="link">Xem từng lần chỉnh</summary>
              <LogList />
            </details>
          </div>

          {isToday && budget > 0 && (
            <div className="card">
              <h2>Ngân sách quảng cáo hôm nay</h2>
              <div className="num">
                Đã tiêu <b style={{ fontSize: 22 }}>{vnd(m.adSpend)}</b> / {vnd(budget)} <b>{dec((m.adSpend / budget) * 100, 0)}%</b>
              </div>
              <div className="meter">
                <b style={{ width: `${Math.min(100, (m.adSpend / budget) * 100)}%` }} />
              </div>
              <div className="sm mut">So với tổng ngân sách ngày của các chiến dịch đang chạy, số tới {formatVnTime(now)}.</div>
              <p style={{ marginBottom: 0 }}>
                Dự kiến cả ngày khoảng <b className="num">{vnd(Math.round(projected / 1000) * 1000)}</b>.
              </p>
            </div>
          )}

          <div className="card">
            <div className="top" style={{ marginBottom: 6 }}>
              <h2 style={{ margin: 0 }}>{isToday ? "Quảng cáo hôm nay" : "Quảng cáo theo chiến dịch"}</h2>
              <Link className="link" href="/phan-tich?k=7-ngay&tab=quang-cao">
                Tất cả chiến dịch
              </Link>
            </div>
            {isToday ? (
              <TodayCampaigns camps={camps} data={data.ads} roasToday={m.roasGmv} hoursGone={hoursGone} now={now} />
            ) : (
              <CampaignTable camps={camps} />
            )}
          </div>

          <div className="card">
            <h2>Hiệu quả từ khi dùng ShopOps</h2>
            <p style={{ margin: 0 }}>
              Hệ thống bắt đầu tự chỉnh quảng cáo của shop từ {ddmm(addDays(today, -2))}. Sau 3 ngày trọn sẽ có so sánh trước và sau để bạn thấy hiệu
              quả.
            </p>
            <p className="sm mut" style={{ marginBottom: 0 }}>
              Tháng này hệ thống làm thay bạn: 8 lần tăng ngân sách đúng lúc đang ra đơn · 17 lần nâng ROAS ở giờ bán kém.
            </p>
          </div>
        </div>

        <div>
          <div className="card" style={{ borderColor: "var(--acc)" }}>
            <h2>Chờ bạn duyệt</h2>
            <p className="sm" style={{ marginTop: -4 }}>
              “Tự động chọn sản phẩm (cấp shop)” sắp hết ngân sách mà ROAS chưa đạt mục tiêu. Hệ thống đề nghị tăng ngân sách.
            </p>
            <Link href="/quang-cao-tu-dong" className="btn p">
              Xem đề nghị
            </Link>
          </div>

          <div className="card">
            <h2>Hiệu quả hoạt động</h2>
            <table className="hd sm">
              <thead>
                <tr>
                  <th>Chỉ số</th>
                  <th className="r">Shop</th>
                  <th className="r">Mục tiêu</th>
                </tr>
              </thead>
              <tbody>
                {SHOP_PERFORMANCE.map((r) => (
                  <tr key={r.label}>
                    <td>{r.label}</td>
                    <td className={`r num ${r.ok ? "" : "dn"}`}>{r.value}</td>
                    <td className="r num mut">{r.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="sm mut" style={{ marginBottom: 0 }}>
              Shopee cập nhật lúc 01:14 ngày {ddmm(today)}
            </p>
          </div>

          <div className="card">
            <div className="top" style={{ marginBottom: 6 }}>
              <h2 style={{ margin: 0 }}>Cài đặt tự động</h2>
              <Link href="/quang-cao-tu-dong" className="link">
                Chỉnh
              </Link>
            </div>
            <p style={{ margin: 0 }}>
              ROAS mục tiêu <b>{SHOP_ROAS_TARGET}</b> · Tối ưu tự động <b className="up">{onCount} chiến dịch</b>
            </p>
            <div className="actions">
              <Link href="/phan-tich" className="link">
                Phân tích 30 ngày
              </Link>
              <Link href="/ket-noi" className="link">
                Quản lý shop
              </Link>
            </div>
          </div>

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

function LogList() {
  return (
    <div className="rows" style={{ marginTop: 8 }}>
      {TODAY_LOG.map((l, i) => (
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
  );
}

function TodayCampaigns(props: {
  camps: CampaignRow[];
  data: { campaignId: string; dailyBudget: number | null }[];
  roasToday: number | null;
  hoursGone: number;
  now: Date;
}) {
  const rows = props.camps.map((c) => {
    const budget = props.data.find((a) => a.campaignId === c.campaignId)?.dailyBudget ?? null;
    const auto = CAMPAIGN_AUTO[c.campaignId] ?? { target: SHOP_ROAS_TARGET, adjustments: 0, on: false };
    const rate = c.expense / props.hoursGone;
    const hoursLeft = budget && rate > 0 ? (budget - c.expense) / rate : Infinity;
    const endsAt = new Date(props.now.getTime() + (Number.isFinite(hoursLeft) ? hoursLeft : 48) * 3_600_000);
    const endsToday = Number.isFinite(hoursLeft) && vnDateKey(endsAt) === vnDateKey(props.now);
    const r = c.roas ?? 0;
    const few = c.clicks < 20;
    const status = few ? "Theo dõi" : r >= auto.target ? "Tốt" : r >= auto.target * 0.8 ? "Theo dõi" : "Cảnh báo";
    const note = few ? "chưa đủ số để đánh giá" : r >= auto.target ? "đạt mục tiêu" : r >= auto.target * 0.8 ? "gần mục tiêu" : "dưới mục tiêu";
    return { c, budget, auto, endsAt, endsToday, status, note };
  });
  const soon = rows.filter((x) => x.endsToday).length;
  return (
    <>
      <p style={{ marginTop: 0 }}>
        ROAS hôm nay <b>{roas(props.roasToday)}</b> (mục tiêu {SHOP_ROAS_TARGET}).{" "}
        {soon > 0 && <b style={{ color: "var(--warn)" }}>{soon} chiến dịch sắp hết ngân sách.</b>}
      </p>
      <div className="scroll">
        <table className="camp">
          <thead>
            <tr>
              <th>Chiến dịch</th>
              <th className="r">Chi phí</th>
              <th className="r">ROAS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, budget, auto, endsAt, endsToday, status, note }) => (
              <tr key={c.campaignId}>
                <td>
                  <b>{c.campaignName}</b>
                  <div className="meter" style={{ height: 6, margin: "6px 0" }}>
                    <b style={{ width: `${budget ? Math.min(100, (c.expense / budget) * 100) : 0}%` }} />
                  </div>
                  <div className="sm mut">
                    <span className={`tag ${status === "Tốt" ? "t-ok" : status === "Theo dõi" ? "t-warn" : "t-bad"}`}>{status}</span> {note} ·{" "}
                    {endsToday ? <b style={{ color: "var(--warn)" }}>dự kiến hết lúc {formatVnTime(endsAt)}</b> : "đủ tới hết ngày"} · hệ thống đã chỉnh{" "}
                    {auto.adjustments} lần
                  </div>
                </td>
                <td className="r num" data-l="Chi phí">
                  {vnd(c.expense)}
                  <div className="sm mut">/ {budget ? vnd(budget) : "không giới hạn"}</div>
                </td>
                <td className="r num" data-l="ROAS">
                  <b className={(c.roas ?? 0) >= auto.target ? "up" : "dn"}>{roas(c.roas)}</b>
                  <div className="sm mut">mục tiêu {dec(auto.target, 1)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function CampaignTable({ camps }: { camps: CampaignRow[] }) {
  return (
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
              <td colSpan={5} className="mut">
                Chưa có chi phí quảng cáo trong kỳ này.
              </td>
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
              <td className="r num" data-l="Chi phí">
                {vnd(c.expense)}
              </td>
              <td className="r num" data-l="Doanh số QC">
                {vnd(c.gmv)}
              </td>
              <td className="r num" data-l="Đơn">
                {c.orders}
              </td>
              <td className="r num" data-l="ROAS">
                <b>{roas(c.roas)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
