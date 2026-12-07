import { authState, createSession, safeEqual, SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth";

/** Nhận mật khẩu từ trang đăng nhập; đúng thì đặt cookie phiên rồi về trang chủ. */
export async function POST(request: Request) {
  const back = (q: string) => new Response(null, { status: 303, headers: { Location: `/dang-nhap${q}` } });
  if (authState() !== "ready") return back("?loi=chua-cai");

  const form = await request.formData().catch(() => null);
  const pw = String(form?.get("matkhau") ?? "");
  if (!safeEqual(pw, process.env.APP_PASSWORD!)) {
    // Chậm lại một chút để việc dò mật khẩu tốn thời gian.
    await new Promise((r) => setTimeout(r, 1000));
    return back("?loi=sai");
  }

  const token = await createSession(process.env.AUTH_SECRET!);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(null, {
    status: 303,
    headers: { Location: "/", "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}` },
  });
}
