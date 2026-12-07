import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { Kpi } from "@/components/kpi";
import { LoadError } from "@/components/load-error";
import {
  adHourMap,
  byChannel,
  byProvince,
  byWeekday,
  cancelReasons,
  orderHeatmap,
  orderValueBuckets,
  ordersByHour,
  paretoCount,
  productTable,
  profitInput,
  repeatRate,
  suggestions,
} from "@/lib/analytics";
import { DailyChart } from "@/components/charts";
import { COST_BY_NAME } from "@/lib/mock/catalog";
import { TRAFFIC_SOURCES, visitsForDay } from "@/lib/mock/shop-ops";
import { getShopDataSource } from "@/lib/shopee";
import { isCancelled } from "@/lib/metrics";
import { toTimeRange } from "@/lib/range";
import { addDays, vnDateKey } from "@/lib/time";
import { ProfitPanel } from "./profit-panel";
import { dec, money, pct, roas, vnd } from "@/lib/format";
import { campaignTable, change, computeMetrics, dailySeries } from "@/lib/metrics";
import { loadPeriods } from "@/lib/load";
import { parseRange } from "@/lib/range";

export const metadata = { title: "Phân tích — WellNex" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS = [
  { id: "tong-quan", label: "Tổng quan" },
  { id: "ban-hang", label: "Bán hàng" },
  { id: "san-pham", label: "Sản phẩm" },
  { id: "don-huy", label: "Đơn huỷ" },
  { id: "quang-cao", label: "Quảng cáo" },
  { id: "khach-hang", label: "Khách hàng" },
  { id: "lai-lo", label: "Lãi lỗ" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function PhanTichPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="mut">Đang tải số liệu…</p>}>
      <PhanTich searchParams={searchParams} />
    </Suspense>
  );
}

async function PhanTich({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await io();
  const now = new Date();
  const k = params.k === "7-ngay" ? "7-ngay" : "30-ngay";
  const tab: Tab = TABS.some((t) => t.id === params.tab) ? (params.tab as Tab) : "tong-quan";
  const range = parseRange({ k }, now);

  let data;
  try {
    data = await loadPeriods(range, now);
  } catch (e) {
    return <LoadError error={e} />;
  }
  const m = computeMetrics(data.orders, data.ads);
  const p = computeMetrics(data.prevOrders, data.prevAds);
  const href = (t: Tab, kk = k) => `/phan-tich?k=${kk}${t === "tong-quan" ? "" : `&tab=${t}`}`;

  return (
    <>
      <div className="top">
        <div>
          <h1>Phân tích</h1>
          <div className="mut sm">
            {range.label} gần nhất · so với {range.days.length} ngày trước đó
          </div>
        </div>
        <div className="range">
          <Link href={href(tab, "7-ngay")} className={k === "7-ngay" ? "btn on" : "btn"}>
            7 ngày
          </Link>
          <Link href={href(tab, "30-ngay")} className={k === "30-ngay" ? "btn on" : "btn"}>
            30 ngày
          </Link>
        </div>
      </div>

      <nav className="tabs" aria-label="Mục phân tích">
        {TABS.map((t) => (
          <Link key={t.id} href={href(t.id)} className={t.id === tab ? "tab on" : "tab"}>
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "tong-quan" && <TongQuan m={m} p={p} data={data} range={range} />}
      {tab === "san-pham" && <SanPham data={data} />}
      {tab === "don-huy" && <DonHuy m={m} data={data} />}
      {tab === "quang-cao" && <QuangCao data={data} />}
      {tab === "ban-hang" && <BanHang range={range} data={data} />}
      {tab === "khach-hang" && <KhachHang data={data} />}
      {tab === "lai-lo" && <LaiLo data={data} now={now} />}
    </>
  );
}

type Data = Awaited<ReturnType<typeof loadPeriods>>;
type M = ReturnType<typeof computeMetrics>;

function TongQuan({ m, p, data, range }: { m: M; p: M; data: Data; range: ReturnType<typeof parseRange> }) {
  const visits = range.days.reduce((s, d) => s + visitsForDay(d), 0);
  const prevVisits = range.days.reduce((s, d) => s + visitsForDay(addDays(d, -range.days.length)), 0);
  const conv = visits ? m.orderCount / visits : 0;
  const prevConv = prevVisits ? p.orderCount / prevVisits : 0;
  const adShare = m.netRevenue ? data.orders.filter((o) => o.channel === "Quảng cáo" && !isCancelled(o)).reduce((s, o) => s + o.totalAmount, 0) / m.grossSales : 0;
  const rep = repeatRate(data.orders);
  const impressions = data.ads.reduce((s, a) => s + a.impressions, 0);
  const clicks = data.ads.reduce((s, a) => s + a.clicks, 0);
  const adOrders = data.ads.reduce((s, a) => s + a.orders, 0);
  const kept = m.orderCount - m.cancelledCount - m.returnedCount;
  const tasks = suggestions(m, p, data.orders, data.ads);
  const heat = orderHeatmap(data.orders);
  const max = Math.max(1, ...heat.flat());
  const reasons = cancelReasons(data.orders).slice(0, 5);
  const funnel: [string, number, string][] = [
    ["Lượt hiển thị QC", impressions, "Điểm bắt đầu"],
    ["Lượt nhấp", clicks, `${pct(impressions ? clicks / impressions : null, 2)} tỷ lệ nhấp`],
    ["Đơn từ QC", adOrders, `${pct(clicks ? adOrders / clicks : null)} nhấp thành đơn`],
  ];
  return (
    <>
      <div className="kpis">
        <Kpi label="Doanh số" value={money(m.grossSales)} d={change(m.grossSales, p.grossSales)} />
        <Kpi label="Sau huỷ, hoàn" value={money(m.netRevenue)} d={change(m.netRevenue, p.netRevenue)} highlight />
        <Kpi label="Đơn hàng" value={String(m.orderCount)} d={change(m.orderCount, p.orderCount)} />
        <Kpi label="Lượt truy cập" value={visits.toLocaleString("vi-VN")} d={change(visits, prevVisits)} />
        <Kpi label="Tỷ lệ chuyển đổi" value={pct(conv, 2)} d={change(conv, prevConv)} />
        <Kpi label="Giá trị đơn trung bình" value={vnd(m.orderCount ? m.grossSales / m.orderCount : 0)} />
        <Kpi label="Chi phí quảng cáo" value={money(m.adSpend)} d={change(m.adSpend, p.adSpend)} upIsBad />
        <Kpi label="ROAS" value={roas(m.roasGmv)} d={change(m.roasGmv, p.roasGmv)} />
      </div>

      <div className="card">
        <h2>
          Việc nên làm <span className="sm mut" style={{ fontWeight: 400 }}>rút ra từ số liệu trong kỳ</span>
        </h2>
        {tasks.length === 0 && <p className="mut">Chưa thấy điều gì bất thường.</p>}
        {tasks.map((t) => (
          <div key={t.title} className="task">
            <span className={`tag t-${t.tone}`}>{t.title}</span>
            <p>{t.body}</p>
          </div>
        ))}
      </div>

      <div className="g2">
        <div className="card">
          <h2>Phễu quảng cáo</h2>
          <div className="funnel">
            {funnel.map(([l, v, d], i) => (
              <div key={l}>
                <div className="sm mut">{l}</div>
                <b className="num" style={{ fontSize: 20 }}>
                  {v.toLocaleString("vi-VN")}
                </b>
                <div className="meter">
                  <b style={{ width: `${[100, 60, 30][i]}%` }} />
                </div>
                <div className="sm mut">{d}</div>
              </div>
            ))}
          </div>
          <p className="sm mut" style={{ marginBottom: 0 }}>
            Cả shop: {visits.toLocaleString("vi-VN")} lượt truy cập → {m.orderCount} đơn đặt → giữ được {kept} đơn ({pct(m.orderCount ? kept / m.orderCount : null, 0)}) sau huỷ và hoàn.
          </p>
        </div>
        <div className="card">
          <h2>Doanh số quảng cáo và tự nhiên</h2>
          <div className="stackbar" role="img" aria-label="Tỷ trọng doanh số">
            <b style={{ width: `${adShare * 100}%`, background: "var(--acc)" }} />
            <b style={{ width: `${(1 - adShare) * 100}%`, background: "var(--s2)" }} />
          </div>
          <div className="legend">
            <span><i style={{ background: "var(--acc)" }} />Từ quảng cáo {pct(adShare, 0)}</span>
            <span><i style={{ background: "var(--s2)" }} />Tự nhiên và kênh khác {pct(1 - adShare, 0)}</span>
          </div>
          <p className="sm mut">Tự nhiên càng cao thì shop càng ít phụ thuộc quảng cáo.</p>
          <h2 style={{ marginTop: 12 }}>Khách quay lại</h2>
          <p style={{ margin: 0 }}>
            <b className="num" style={{ fontSize: 22 }}>{pct(rep.rate)}</b> <span className="mut">· {rep.repeat}/{rep.buyers} khách mua từ 2 đơn trở lên trong kỳ</span>
          </p>
        </div>
        <div className="card">
          <h2>Doanh thu mất ở đâu</h2>
          <div className="num" style={{ fontSize: 22, fontWeight: 700 }}>
            {money(m.cancelledAmount + m.returnedAmount)}{" "}
            <span className="sm mut" style={{ fontWeight: 400 }}>
              bằng {pct(m.grossSales ? (m.cancelledAmount + m.returnedAmount) / m.grossSales : null)} doanh số
            </span>
          </div>
          <Bars
            rows={[
              [`Đơn huỷ · ${m.cancelledCount} đơn`, m.cancelledAmount, money(m.cancelledAmount)],
              [`Hoàn, trả hàng · ${m.returnedCount} đơn`, m.returnedAmount, money(m.returnedAmount)],
            ]}
          />
        </div>
      </div>

      <div className="g2">
        <div className="card">
          <h2>Đơn hàng theo giờ</h2>
          <div className="heat" role="img" aria-label="Số đơn theo thứ và giờ">
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} style={{ textAlign: "center" }}>
                {h % 6 ? "" : h}
              </span>
            ))}
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].flatMap((d, di) => [
              <span key={d}>{d}</span>,
              ...heat[di].map((n, h) => <i key={`${d}${h}`} title={`${d} ${h}h: ${n} đơn`} style={{ opacity: 0.06 + (n / max) * 0.94 }} />),
            ])}
          </div>
          <p className="sm mut">Ô càng đậm càng nhiều đơn. Rê chuột để xem số.</p>
        </div>
        <div className="card">
          <h2>Lý do huỷ đơn</h2>
          {reasons.length === 0 ? <p className="mut">Không có đơn huỷ.</p> : <Bars rows={reasons.map((r) => [r.reason, r.count, `${r.count}`])} />}
        </div>
      </div>
    </>
  );
}

function SanPham({ data }: { data: Data }) {
  const rows = productTable(data.orders);
  const n = paretoCount(rows);
  return (
    <>
      <div className="card">
        <h2>
          {n}/{rows.length} sản phẩm tạo ra 80% doanh thu
        </h2>
        <p className="sm mut" style={{ marginTop: -6 }}>
          Doanh thu thuần, đã bỏ đơn huỷ và hoàn.
        </p>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>#</th>
                <th>Sản phẩm</th>
                <th className="r">Đã bán</th>
                <th className="r">Doanh thu</th>
                <th className="r">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.name}>
                  <td data-l="#" className="num">{i + 1}</td>
                  <td data-l="Sản phẩm">
                    <b>{r.name}</b>
                    {i < n && <span className="tag t-ok" style={{ marginLeft: 6 }}>nhóm 80%</span>}
                  </td>
                  <td data-l="Đã bán" className="r num">{r.quantity}</td>
                  <td data-l="Doanh thu" className="r num">{vnd(r.revenue)}</td>
                  <td data-l="Tỷ trọng" className="r num">{pct(r.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function DonHuy({ m, data }: { m: M; data: Data }) {
  const reasons = cancelReasons(data.orders);
  const cancelled = data.orders.filter((o) => o.status === "CANCELLED" || o.status === "IN_CANCEL");
  const group = (key: (o: (typeof cancelled)[number]) => string) => {
    const map = new Map<string, { k: string; n: number; v: number }>();
    for (const o of cancelled) {
      const k = key(o);
      const r = map.get(k) ?? { k, n: 0, v: 0 };
      r.n += 1;
      r.v += o.totalAmount;
      map.set(k, r);
    }
    return [...map.values()].sort((a, b) => b.v - a.v);
  };
  const byProduct = group((o) => o.items[0]?.name ?? "Không rõ");
  const byProv = group((o) => o.province ?? "Không rõ");
  const real = cancelled.filter((o) => o.cancelReason !== "Chưa được thanh toán");
  return (
    <>
      <div className="st4">
        <div>
          <span className="sm mut">Đơn huỷ</span>
          <b>{m.cancelledCount}</b>
        </div>
        <div>
          <span className="sm mut">Giá trị mất</span>
          <b className="num">{money(m.cancelledAmount)}</b>
        </div>
        <div>
          <span className="sm mut">Tỷ lệ huỷ theo đơn</span>
          <b>{pct(m.orderCount ? m.cancelledCount / m.orderCount : null)}</b>
        </div>
        <div>
          <span className="sm mut">Mất đơn thật</span>
          <b>{real.length}</b>
          <span className="sm mut">bỏ đơn chưa thanh toán</span>
        </div>
      </div>
      <div className="g2">
        <div className="card">
          <h2>Theo sản phẩm</h2>
          {byProduct.length === 0 ? <p className="mut">Không có đơn huỷ.</p> : <Bars rows={byProduct.map((r) => [`${r.k} · ${r.n} đơn`, r.v, money(r.v)])} />}
        </div>
        <div className="card">
          <h2>Theo tỉnh</h2>
          {byProv.length === 0 ? <p className="mut">Không có đơn huỷ.</p> : <Bars rows={byProv.map((r) => [`${r.k} · ${r.n} đơn`, r.v, money(r.v)])} />}
        </div>
      </div>
      <div className="g2">
        <div className="card">
          <h2>Lý do Shopee ghi</h2>
          {reasons.length === 0 ? <p className="mut">Không có đơn huỷ.</p> : <Bars rows={reasons.map((r) => [`${r.reason} · ${r.count} đơn`, r.amount, money(r.amount)])} />}
        </div>
        <div className="card">
          <h2>Đơn huỷ gần nhất</h2>
          <div className="rows">
            {cancelled
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
              .slice(0, 8)
              .map((o) => (
                <div key={o.orderSn}>
                  <span>
                    <span className="num">{o.orderSn}</span>
                    <div className="sm mut">
                      {o.items[0]?.name} · {o.cancelReason}
                    </div>
                  </span>
                  <b className="num">{vnd(o.totalAmount)}</b>
                </div>
              ))}
          </div>
        </div>
      </div>
    </>
  );
}

function QuangCao({ data }: { data: Data }) {
  const rows = campaignTable(data.ads);
  const hours = adHourMap(data.orders, data.ads);
  const avg = hours.reduce((s, h) => s + h.roas * h.spend, 0) / Math.max(1, hours.reduce((s, h) => s + h.spend, 0));
  const good = hours.filter((h) => h.roas >= avg * 1.3).map((h) => h.hour);
  const bad = hours.filter((h) => h.roas < avg * 0.6).map((h) => h.hour);
  const tone = (r: number) => (r >= avg * 1.3 ? "var(--ok)" : r < avg * 0.6 ? "var(--bad)" : "var(--line)");
  return (
    <>
    <div className="card">
      <h2>Giờ nào nên dồn tiền</h2>
      <div className="hourmap" role="img" aria-label="ROAS ước tính theo giờ">
        {hours.map((h) => (
          <div key={h.hour} title={`${h.hour}h–${h.hour + 1}h: ROAS ~${dec(h.roas, 1)}, chi ~${money(h.spend)}`}>
            <b style={{ background: tone(h.roas) }} />
            <span>{h.hour % 3 ? "" : `${h.hour}h`}</span>
          </div>
        ))}
      </div>
      <div className="legend">
        <span><i style={{ background: "var(--ok)" }} />Nên dồn tiền: {good.map((h) => `${h}h`).join(", ") || "—"}</span>
        <span><i style={{ background: "var(--bad)" }} />Nên tắt hoặc giảm: {bad.map((h) => `${h}h`).join(", ") || "—"}</span>
      </div>
      <p className="sm mut" style={{ marginBottom: 0 }}>ROAS theo giờ là ước tính (ROAS trung bình {dec(avg, 1)}). Rê chuột lên từng ô để xem số.</p>
    </div>
    <div className="card">
      <h2>Hiệu quả chiến dịch</h2>
      <div className="scroll">
        <table className="stack">
          <thead>
            <tr>
              <th>Chiến dịch</th>
              <th className="r">Chi phí</th>
              <th className="r">Doanh số QC</th>
              <th className="r">Nhấp</th>
              <th className="r">CPC</th>
              <th className="r">Đơn</th>
              <th className="r">ROAS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.campaignId}>
                <td data-l="Chiến dịch">
                  <b>{c.campaignName}</b>
                </td>
                <td data-l="Chi phí" className="r num">{vnd(c.expense)}</td>
                <td data-l="Doanh số QC" className="r num">{vnd(c.gmv)}</td>
                <td data-l="Nhấp" className="r num">{c.clicks.toLocaleString("vi-VN")}</td>
                <td data-l="CPC" className="r num">{vnd(c.clicks ? c.expense / c.clicks : 0)}</td>
                <td data-l="Đơn" className="r num">{c.orders}</td>
                <td data-l="ROAS" className="r num">
                  <b>{c.roas == null ? "—" : dec(c.roas, 2)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}

function Bars({ rows }: { rows: [string, number, string][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <>
      {rows.map(([label, v, shown]) => (
        <div key={label} className="hbar">
          <div>
            {label}
            <div className="meter">
              <b style={{ width: `${(v / max) * 100}%` }} />
            </div>
          </div>
          <b className="num">{shown}</b>
        </div>
      ))}
    </>
  );
}

function BanHang({ range, data }: { range: ReturnType<typeof parseRange>; data: Data }) {
  const wd = byWeekday(data.orders, data.ads);
  const maxWd = Math.max(1, ...wd.map((w) => w.revenuePerDay));
  const ch = byChannel(data.orders);
  const hours = ordersByHour(data.orders.filter((o) => !isCancelled(o)));
  const maxH = Math.max(1, ...hours);
  const best = wd.reduce((a, b) => (b.revenuePerDay > a.revenuePerDay ? b : a));
  return (
    <>
      <div className="card">
        <h2>Doanh thu thuần và chi phí quảng cáo theo ngày</h2>
        <div className="chart-wrap">
          <DailyChart points={dailySeries(range.days, data.orders, data.ads)} />
        </div>
        <div className="legend">
          <span><i style={{ background: "var(--acc)" }} />Doanh thu thuần</span>
          <span><i style={{ background: "var(--s2)" }} />Chi phí quảng cáo</span>
        </div>
      </div>
      <div className="g2">
        <div className="card">
          <h2>Theo thứ trong tuần</h2>
          <p className="sm mut" style={{ marginTop: -6 }}>
            {best.day} bán tốt nhất, trung bình {money(best.revenuePerDay)} mỗi ngày.
          </p>
          <table className="sm">
            <thead>
              <tr>
                <th>Thứ</th>
                <th>Doanh thu / ngày</th>
                <th className="r">Đơn / ngày</th>
                <th className="r">ROAS</th>
              </tr>
            </thead>
            <tbody>
              {wd.map((w) => (
                <tr key={w.day}>
                  <td>{w.day}</td>
                  <td>
                    <div className="hbar" style={{ margin: 0 }}>
                      <div className="meter" style={{ margin: 0 }}>
                        <b style={{ width: `${(w.revenuePerDay / maxWd) * 100}%` }} />
                      </div>
                      <span className="num">{money(w.revenuePerDay)}</span>
                    </div>
                  </td>
                  <td className="r num">{dec(w.ordersPerDay, 1)}</td>
                  <td className="r num">{w.roas == null ? "—" : dec(w.roas, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Theo kênh</h2>
          <Bars rows={ch.map((c) => [`${c.channel} · ${c.orders} đơn`, c.revenue, money(c.revenue)])} />
          <h2 style={{ marginTop: 16 }}>Theo giờ</h2>
          <div className="hours" role="img" aria-label="Số đơn theo giờ">
            {hours.map((n, h) => (
              <div key={h} title={`${h}h: ${n} đơn`}>
                <b style={{ height: `${(n / maxH) * 100}%` }} />
                <span>{h % 3 ? "" : h}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function KhachHang({ data }: { data: Data }) {
  const prov = byProvince(data.orders).slice(0, 10);
  const val = orderValueBuckets(data.orders);
  const rep = repeatRate(data.orders);
  return (
    <>
      <div className="st4">
        <div>
          <span className="sm mut">Người mua</span>
          <b>{rep.buyers}</b>
        </div>
        <div>
          <span className="sm mut">Khách mua lại</span>
          <b>{rep.repeat}</b>
        </div>
        <div>
          <span className="sm mut">Tỷ lệ mua lại</span>
          <b>{pct(rep.rate)}</b>
        </div>
        <div>
          <span className="sm mut">Giá trị đơn ở giữa</span>
          <b className="num">{money(val.median)}</b>
        </div>
      </div>
      <div className="g2">
        <div className="card">
          <h2>Nguồn truy cập</h2>
          <Bars rows={TRAFFIC_SOURCES.map(([l, v]) => [l, v, `${v}%`])} />
          <p className="sm mut">Tỷ lệ mẫu. Bản thật lấy từ số liệu lượt truy cập của Shopee.</p>
        </div>
        <div className="card">
          <h2>Phân bố giá trị đơn</h2>
          <Bars rows={val.buckets.map((b) => [b.label, b.count, `${b.count} đơn`])} />
          <div className="task" style={{ paddingBottom: 0 }}>
            <span className="tag t-ok">Gợi ý mã giảm giá</span>
            <p>
              Một nửa số đơn dưới {money(val.median)}. Đặt mã giảm giá cho đơn từ <b className="num">{vnd(val.threshold)}</b> để khách mua thêm một món
              mới đủ điều kiện.
            </p>
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Tỷ lệ chốt theo tỉnh</h2>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Tỉnh/thành</th>
                <th className="r">Đơn đặt</th>
                <th className="r">Giữ được</th>
                <th className="r">Tỷ lệ giữ đơn</th>
                <th className="r">Doanh thu</th>
              </tr>
            </thead>
            <tbody>
              {prov.map((r) => (
                <tr key={r.province}>
                  <td data-l="Tỉnh/thành">{r.province}</td>
                  <td data-l="Đơn đặt" className="r num">{r.orders}</td>
                  <td data-l="Giữ được" className="r num">{r.kept}</td>
                  <td data-l="Tỷ lệ giữ đơn" className={`r num ${r.keepRate < 0.8 ? "dn" : ""}`}>{pct(r.keepRate, 0)}</td>
                  <td data-l="Doanh thu" className="r num">{money(r.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sm mut" style={{ marginBottom: 0 }}>Tỉnh có tỷ lệ giữ đơn thấp (đỏ) nên cân nhắc tắt COD hoặc yêu cầu xác nhận trước khi gửi.</p>
      </div>
    </>
  );
}

async function LaiLo({ data, now }: { data: Data; now: Date }) {
  const today = vnDateKey(now);
  const r6 = toTimeRange(addDays(today, -179), today);
  const src = getShopDataSource();
  const [o6, a6] = await Promise.all([src.getOrders(r6), src.getAdDailyPerformance(r6)]);
  const input = { ...profitInput(data.orders, data.ads), months: profitInput(o6, a6).months };
  return (
    <div data-island="profit" data-props={JSON.stringify({ input, initialCosts: COST_BY_NAME })}>
      <ProfitPanel input={input} initialCosts={COST_BY_NAME} />
    </div>
  );
}

