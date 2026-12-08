import type { BrowserContext, Response } from "playwright";
import { BASE } from "./seller-centre";

/**
 * "Học" trang Kênh Người Bán: robot mở các trang Đơn hàng, Quảng cáo, Phân tích bán hàng
 * như người dùng bình thường, và ghi lại HÌNH DẠNG dữ liệu Shopee trả về cho trang
 * (tên trường và kiểu dữ liệu, KHÔNG ghi giá trị thật như tên khách, số tiền).
 * Bản hình dạng này dùng để viết phần đọc số chính xác, vì Shopee không công bố cấu trúc trang.
 */
export const PAGES = [
  "/portal/sale/order", // Tất cả đơn hàng
  "/portal/marketing/pas/index", // Quảng cáo Shopee
  "/datacenter/dashboard", // Phân tích bán hàng
];

export interface Captured {
  page: string;
  path: string;
  shape: unknown;
}

/** Thay mọi giá trị bằng tên kiểu, mảng chỉ giữ phần tử đầu. */
export function shapeOf(v: unknown, depth = 0): unknown {
  if (depth > 14) return "…";
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0], depth + 1)] : [];
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shapeOf(x, depth + 1)]));
  return v === null ? "null" : typeof v;
}

/** Tìm shop_id và tên shop trong các dữ liệu Shopee trả về (trường hay gặp: shopid/shop_id, name/shop_name). */
export function findShop(bodies: unknown[]): { id: string; name: string } | null {
  const stack = [...bodies];
  while (stack.length) {
    const v = stack.pop();
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const id = o.shopid ?? o.shop_id;
    const name = o.shop_name ?? o.name;
    if ((typeof id === "number" || typeof id === "string") && String(id).match(/^\d{4,}$/) && typeof name === "string" && name) return { id: String(id), name };
    stack.push(...Object.values(o));
  }
  return null;
}

/** Số trang đơn hàng tối đa robot lật mỗi lần (mỗi trang ~40 đơn). */
const MAX_ORDER_PAGES = Number(process.env.ROBOT_SO_TRANG_DON ?? 5);

/** Lật sang trang kế tiếp của danh sách đơn như người bấm nút "›"; hết trang thì dừng. */
async function nextPages(page: import("playwright").Page, times: number) {
  for (let i = 0; i < times; i++) {
    const next = page.locator("button.eds-pager__button-next, .eds-pager__button-next").first();
    if ((await next.count()) === 0 || (await next.isDisabled().catch(() => true))) return;
    await next.click().catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500 + Math.random() * 2500));
  }
}

/** Trang Quảng cáo mở sẵn "Hôm qua": bấm ô chọn ngày rồi chọn "Hôm nay" như người dùng (trang tự tải số hôm nay). */
async function chooseToday(page: import("playwright").Page) {
  try {
    await page.getByText(/^Hôm qua/).first().click({ timeout: 8000 });
    await page.getByText("Hôm nay", { exact: true }).first().click({ timeout: 8000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
  } catch {
    /* không chọn được thì vẫn có số hôm qua */
  }
}

export async function discover(ctx: BrowserContext): Promise<{ captured: Captured[]; bodies: unknown[]; responses: { path: string; body: unknown; req?: string }[] }> {
  const captured: Captured[] = [];
  const bodies: unknown[] = [];
  const responses: { path: string; body: unknown; req?: string }[] = [];
  const page = await ctx.newPage();
  let current = "";
  const onResponse = async (res: Response) => {
    const url = new URL(res.url());
    if (!url.pathname.startsWith("/api/") || !(res.headers()["content-type"] ?? "").includes("json")) return;
    try {
      const body = await res.json();
      bodies.push(body);
      responses.push({ path: url.pathname, body, req: res.request().postData() ?? undefined });
      captured.push({ page: current, path: url.pathname, shape: shapeOf(body) });
    } catch {
      /* bỏ qua phản hồi không đọc được */
    }
  };
  page.on("response", onResponse);
  try {
    for (const p of PAGES) {
      current = p;
      await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 3000 + Math.random() * 3000));
      if (p.includes("/marketing/pas")) await chooseToday(page);
      if (p === "/portal/sale/order") await nextPages(page, MAX_ORDER_PAGES - 1);
    }
  } finally {
    page.off("response", onResponse);
    await page.close();
  }
  return { captured, bodies, responses };
}
