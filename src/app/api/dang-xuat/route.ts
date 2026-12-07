import { SESSION_COOKIE } from "@/lib/auth";

/** Xoá cookie phiên rồi về trang đăng nhập. */
export async function POST() {
  return new Response(null, {
    status: 303,
    headers: { Location: "/dang-nhap", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` },
  });
}
