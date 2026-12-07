/** Định dạng số kiểu Việt Nam. */

export const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")}đ`;

/** 12.800.000 → "12,8 triệu"; số nhỏ hơn 1 triệu giữ dạng đồng. */
export function money(n: number): string {
  if (Math.abs(n) >= 1e9) return `${dec(n / 1e9, 2)} tỷ`;
  if (Math.abs(n) >= 1e6) return `${dec(n / 1e6, 1)} triệu`;
  return vnd(n);
}

export const dec = (n: number, digits = 1) =>
  n.toLocaleString("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const pct = (r: number | null, digits = 1) => (r == null ? "—" : `${dec(r * 100, digits)}%`);

export const roas = (r: number | null) => (r == null ? "—" : dec(r, 2));

/** +12,3% / −4,0% ; null → "" */
export function delta(r: number | null): string {
  if (r == null) return "";
  const sign = r > 0 ? "+" : r < 0 ? "−" : "";
  return `${sign}${dec(Math.abs(r) * 100, 1)}%`;
}
