import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { Kpi } from "@/components/kpi";
import { LoadError } from "@/components/load-error";
import { cancelReasons, orderHeatmap, paretoCount, productTable, suggestions } from "@/lib/analytics";
import { dec, money, pct, roas, vnd } from "@/lib/format";
import { campaignTable, change, computeMetrics } from "@/lib/metrics";
import { loadPeriods } from "@/lib/load";
import { parseRange } from "@/lib/range";

export const metadata = { title: "Phân tích — ShopOps" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS = [
  { id: "tong-quan", label: "Tổng quan" },
  { id: "san-pham", label: "Sản phẩm" },
  { id: "don-huy", label: "Đơn huỷ" },
  { id: "quang-cao", label: "Quảng cáo" },
] as const;
const SOON_TABS = ["Bán hàng", "Khách hàng", "Lãi lỗ"];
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
        {SOON_TABS.map((s) => (
          <span key={s} className="tab soon" title="Sắp có">
            {s} · sắp có
          </span>
        ))}
      </nav>

      {tab === "tong-quan" && <TongQuan m={m} p={p} data={data} />}
      {tab === "san-pham" && <SanPham data={data} />}
      {tab === "don-huy" && <DonHuy m={m} data={data} />}
      {tab === "quang-cao" && <QuangCao data={data} />}
    </>
  );
}

type Data = Awaited<ReturnType<typeof loadPeriods>>;
type M = ReturnType<typeof computeMetrics>;

function TongQuan({ m, p, data }: { m: M; p: M; data: Data }) {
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
            Cả shop: {m.orderCount} đơn đặt, giữ được {kept} đơn ({pct(m.orderCount ? kept / m.orderCount : null, 0)}) sau huỷ và hoàn.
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
  return (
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
