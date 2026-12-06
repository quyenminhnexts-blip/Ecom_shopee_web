/**
 * Ngày giờ theo giờ Việt Nam (UTC+7, không có giờ mùa hè).
 * Dùng độ lệch cố định để máy chủ ở múi giờ nào cũng tính ra cùng một ngày.
 */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam của một thời điểm. */
export function vnDateKey(d: Date): string {
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Giờ (0–23) theo giờ Việt Nam. */
export function vnHour(d: Date): number {
  return new Date(d.getTime() + VN_OFFSET_MS).getUTCHours();
}

/** Thời điểm 0h (giờ Việt Nam) của ngày YYYY-MM-DD. */
export function vnStartOfDay(dateKey: string): Date {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) - VN_OFFSET_MS);
}

export function addDays(dateKey: string, days: number): string {
  return vnDateKey(new Date(vnStartOfDay(dateKey).getTime() + days * DAY_MS));
}

/** Danh sách ngày từ fromKey tới toKey (tính cả hai đầu). */
export function eachDay(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  for (let k = fromKey; k <= toKey; k = addDays(k, 1)) out.push(k);
  return out;
}

export function isDateKey(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

export function formatVnTime(d: Date): string {
  const v = new Date(d.getTime() + VN_OFFSET_MS);
  return `${String(v.getUTCHours()).padStart(2, "0")}:${String(v.getUTCMinutes()).padStart(2, "0")}`;
}

/** "2026-12-06" → "06/12" */
export function formatDayMonth(dateKey: string): string {
  return `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`;
}
