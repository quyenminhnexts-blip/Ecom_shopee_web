import { NextResponse, type NextRequest } from "next/server";
import { authState, SESSION_COOKIE, verifySession } from "@/lib/auth";

/**
 * Chặn mọi trang và API khi chưa đăng nhập.
 * Ngoại lệ: trang đăng nhập, và /api/sync (tự có mật khẩu riêng CRON_SECRET cho bộ hẹn giờ).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const state = authState();
  if (state === "open") return NextResponse.next();

  const isPublic = pathname === "/dang-nhap" || pathname === "/api/dang-nhap" || pathname === "/api/sync";
  if (isPublic) return NextResponse.next();

  if (state === "ready" && (await verifySession(process.env.AUTH_SECRET!, request.cookies.get(SESSION_COOKIE)?.value))) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return Response.json({ ok: false, error: "Cần đăng nhập" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/dang-nhap", request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
