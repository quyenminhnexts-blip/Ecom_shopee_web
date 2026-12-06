import { delta } from "@/lib/format";

/** Một ô chỉ số: tên, số lớn, % thay đổi so với kỳ trước (xanh = tốt, đỏ = xấu). */
export function Kpi(props: { label: string; value: string; sub?: string; d?: number | null; upIsBad?: boolean; highlight?: boolean }) {
  const d = props.d ?? null;
  const good = d == null || d === 0 ? null : d > 0 !== !!props.upIsBad;
  return (
    <div className={props.highlight ? "k hl" : "k"}>
      <div className="l">{props.label}</div>
      <div className="v num">{props.value}</div>
      <div className="d">
        {d != null && <span className={good == null ? "" : good ? "up" : "dn"}>{delta(d)} </span>}
        {props.sub}
      </div>
    </div>
  );
}
