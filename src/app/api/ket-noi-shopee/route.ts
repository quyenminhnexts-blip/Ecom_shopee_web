import "server-only";
import { loadSecretKey } from "@/lib/shopee-login/secret-box";
import { isOtp } from "@/lib/shopee-login/status";
import { disconnect, getLoginView, requestSync, saveCredentials, submitOtp } from "@/lib/shopee-login/store";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * Màn "Kết nối shop" gọi vào đây (đã phải đăng nhập WellNex, xem src/proxy.ts).
 *
 * GET  → trạng thái kết nối (không bao giờ trả mật khẩu hay mã).
 * POST { action: "luu", username, password } → lưu tài khoản (khoá mã), robot sẽ đăng nhập.
 * POST { action: "ma", code }                → gửi mã xác minh Shopee cho robot.
 * POST { action: "lay-so" }                  → nhờ robot lấy số ngay.
 * POST { action: "ngat" }                    → xoá tài khoản khỏi WellNex.
 */
const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status });

function setup() {
  const db = getSupabaseAdmin();
  if (!db) return { error: fail("Chưa cấu hình Supabase", 503) };
  let key: Buffer | null;
  try {
    key = loadSecretKey();
  } catch (e) {
    return { error: fail(e instanceof Error ? e.message : "Chìa khoá không hợp lệ", 503) };
  }
  if (!key) return { error: fail("Chưa cài chìa khoá WELLNEX_SECRET_KEY", 503) };
  return { db, key };
}

export async function GET() {
  const s = setup();
  if ("error" in s) return s.error;
  try {
    return Response.json({ ok: true, view: await getLoginView(s.db) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Không đọc được trạng thái", 500);
  }
}

export async function POST(request: Request) {
  const s = setup();
  if ("error" in s) return s.error;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Dữ liệu gửi lên không đọc được", 400);
  }

  try {
    switch (body.action) {
      case "luu": {
        const { username, password } = body;
        if (typeof username !== "string" || username.trim().length < 3 || username.length > 100) return fail("Tên đăng nhập không hợp lệ", 400);
        if (typeof password !== "string" || password.length < 6 || password.length > 200) return fail("Mật khẩu không hợp lệ", 400);
        await saveCredentials(s.db, s.key, username, password);
        break;
      }
      case "ma": {
        if (!isOtp(body.code)) return fail("Mã xác minh gồm 4–8 chữ số", 400);
        if (!(await submitOtp(s.db, s.key, body.code))) return fail("Robot không còn chờ mã. Tải lại trang để xem tình trạng mới.", 409);
        break;
      }
      case "lay-so":
        await requestSync(s.db);
        break;
      case "ngat":
        await disconnect(s.db);
        break;
      default:
        return fail("Yêu cầu không hợp lệ", 400);
    }
    return Response.json({ ok: true, view: await getLoginView(s.db) });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Không lưu được", 500);
  }
}
