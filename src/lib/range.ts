import { addDays, eachDay, isDateKey, vnDateKey, vnStartOfDay } from "./time";

export type Preset = "hom-nay" | "hom-qua" | "7-ngay" | "30-ngay" | "tuy-chon";

export const PRESETS: { id: Exclude<Preset, "tuy-chon">; label: string }[] = [
  { id: "hom-nay", label: "Hôm nay" },
  { id: "hom-qua", label: "Hôm qua" },
  { id: "7-ngay", label: "7 ngày" },
  { id: "30-ngay", label: "30 ngày" },
];

export interface DashboardRange {
  preset: Preset;
  /** Ngày đầu và ngày cuối (tính cả hai), giờ Việt Nam. */
  fromKey: string;
  toKey: string;
  days: string[];
  label: string;
  /** Kỳ liền trước, cùng số ngày, để so sánh. */
  prevFromKey: string;
  prevToKey: string;
}

/** Đọc khoảng thời gian từ URL (?k=7-ngay hoặc ?tu=2026-12-01&den=2026-12-06). */
export function parseRange(params: Record<string, string | string[] | undefined>, now: Date): DashboardRange {
  const today = vnDateKey(now);
  const k = typeof params.k === "string" ? params.k : undefined;
  let preset: Preset = "hom-nay";
  let fromKey = today;
  let toKey = today;

  if (isDateKey(params.tu) && isDateKey(params.den)) {
    preset = "tuy-chon";
    fromKey = params.tu <= params.den ? params.tu : params.den;
    toKey = params.tu <= params.den ? params.den : params.tu;
    if (toKey > today) toKey = today;
    if (fromKey > toKey) fromKey = toKey;
    // Giới hạn 180 ngày, bằng độ dài lịch sử quảng cáo Shopee cho xem.
    if (eachDay(fromKey, toKey).length > 180) fromKey = addDays(toKey, -179);
  } else if (k === "hom-qua") {
    preset = k;
    fromKey = toKey = addDays(today, -1);
  } else if (k === "7-ngay") {
    preset = k;
    fromKey = addDays(today, -6);
  } else if (k === "30-ngay") {
    preset = k;
    fromKey = addDays(today, -29);
  }

  const days = eachDay(fromKey, toKey);
  const label =
    preset === "tuy-chon"
      ? `${fromKey.split("-").reverse().join("/")} – ${toKey.split("-").reverse().join("/")}`
      : PRESETS.find((p) => p.id === preset)!.label;
  return {
    preset,
    fromKey,
    toKey,
    days,
    label,
    prevFromKey: addDays(fromKey, -days.length),
    prevToKey: addDays(fromKey, -1),
  };
}

/** Đổi ngày đầu/cuối thành mốc thời gian [0h ngày đầu, 0h ngày sau ngày cuối). */
export function toTimeRange(fromKey: string, toKey: string) {
  return { from: vnStartOfDay(fromKey), to: vnStartOfDay(addDays(toKey, 1)) };
}
