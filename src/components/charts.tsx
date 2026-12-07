import type { DailyPoint } from "@/lib/metrics";
import { dec, money, vnd } from "@/lib/format";
import { formatDayMonth } from "@/lib/time";

/**
 * Biểu đồ vẽ sẵn trên máy chủ bằng SVG (không cần thư viện).
 * Di chuột lên từng cột/giờ để xem số (thẻ <title>).
 */

const W = 720;
const H = 260;
const PAD = { l: 52, r: 12, t: 12, b: 26 };
const CW = W - PAD.l - PAD.r;
const CH = H - PAD.t - PAD.b;

/** Làm tròn trần trục lên số đẹp: 1, 2, 2.5, 5 × 10^n. */
function niceMax(v: number): number {
  if (v <= 0) return 1_000_000;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function axisLabel(v: number): string {
  if (v === 0) return "0";
  if (v >= 1e6) return `${dec(v / 1e6, v % 1e6 ? 1 : 0)}tr`;
  return `${Math.round(v / 1000)}k`;
}

function YGrid({ max }: { max: number }) {
  const y = (v: number) => PAD.t + CH - (v / max) * CH;
  return (
    <>
      {[0, max / 2, max].map((v) => (
        <g key={v}>
          <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
          <text className="ax" x={PAD.l - 6} y={y(v) + 4} textAnchor="end">
            {axisLabel(v)}
          </text>
        </g>
      ))}
    </>
  );
}

/** Doanh số cộng dồn 0h → 24h: hôm nay (cam, liền) so với hôm qua (xám, nét đứt). */
export function CumulativeChart({ today, yesterday, currentHour }: { today: number[]; yesterday: number[]; currentHour: number }) {
  const max = niceMax(Math.max(...today.slice(0, currentHour + 1), ...yesterday, 0));
  const x = (h: number) => PAD.l + (h / 24) * CW;
  const y = (v: number) => PAD.t + CH - (v / max) * CH;
  const path = (arr: number[], end: number) => {
    let d = `M${x(0)},${y(0)}`;
    for (let h = 0; h < end; h++) d += ` H${x(h + 1)} V${y(arr[h])}`;
    return d;
  };
  const last = today[currentHour] ?? 0;
  return (
    <svg className="fig" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Doanh số cộng dồn hôm nay so với hôm qua">
      <YGrid max={max} />
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} className="ax" x={x(h)} y={H - 6} textAnchor="middle">
          {h}h
        </text>
      ))}
      <path d={path(yesterday, 24)} fill="none" stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" strokeWidth={2} />
      <path d={path(today, currentHour + 1)} fill="none" stroke="var(--acc)" strokeWidth={2} />
      <circle cx={x(currentHour + 1)} cy={y(last)} r={5} fill="var(--acc)" stroke="var(--card)" strokeWidth={2} />
      {Array.from({ length: 24 }, (_, h) => (
        <rect key={h} className="hit" x={x(h)} y={PAD.t} width={CW / 24} height={CH}>
          <title>
            {`Tới hết ${h}h — hôm nay: ${h <= currentHour ? vnd(today[h]) : "chưa tới"} · hôm qua: ${vnd(yesterday[h])}`}
          </title>
        </rect>
      ))}
    </svg>
  );
}

/** Doanh thu thuần (cam) và chi phí quảng cáo (xanh) theo ngày, chung một trục tiền. */
export function DailyChart({ points }: { points: DailyPoint[] }) {
  const max = niceMax(Math.max(...points.map((p) => Math.max(p.netRevenue, p.adSpend)), 0));
  const slot = CW / Math.max(points.length, 1);
  const gap = 2;
  const barW = Math.max(Math.min((slot - 6) / 2 - gap, 22), 2);
  const y = (v: number) => PAD.t + CH - (v / max) * CH;
  const labelEvery = Math.ceil(points.length / 10);
  const r = Math.min(4, barW / 2);
  /** Cột bo tròn 4px ở đầu, chân cột vuông trên trục. */
  const bar = (x0: number, v: number) => {
    const top = y(v);
    const base = y(0);
    if (base - top < r) return `M${x0},${base} V${top} H${x0 + barW} V${base} Z`;
    return `M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + barW - r} Q${x0 + barW},${top} ${x0 + barW},${top + r} V${base} Z`;
  };
  return (
    <svg className="fig" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Doanh thu thuần và chi phí quảng cáo theo ngày">
      <YGrid max={max} />
      {points.map((p, i) => {
        const cx = PAD.l + slot * i + slot / 2;
        return (
          <g key={p.date}>
            {p.netRevenue > 0 && <path className="s1" d={bar(cx - barW - gap / 2, p.netRevenue)} />}
            {p.adSpend > 0 && <path className="s2" d={bar(cx + gap / 2, p.adSpend)} />}
            {i % labelEvery === 0 && (
              <text className="ax" x={cx} y={H - 6} textAnchor="middle">
                {formatDayMonth(p.date)}
              </text>
            )}
            <rect className="hit" x={PAD.l + slot * i} y={PAD.t} width={slot} height={CH}>
              <title>{`${formatDayMonth(p.date)} — doanh thu thuần ${money(p.netRevenue)} · chi phí QC ${money(p.adSpend)}`}</title>
            </rect>
          </g>
        );
      })}
    </svg>
  );
}
