"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [
  { href: "/", label: "Tổng quan" },
  { href: "/phan-tich", label: "Phân tích" },
  { href: "/hang-hoan", label: "Hàng hoàn" },
  { href: "/muc-tieu", label: "Mục tiêu & giá vốn" },
  { href: "/quang-cao-tu-dong", label: "Quảng cáo tự động" },
  { href: "/flash-sale", label: "Flash Sale" },
];

export function NavLinks() {
  const path = usePathname();
  const cls = (href: string) => (path === href ? "on" : undefined);
  return (
    <>
      <div className="grp">Shop của bạn</div>
      {MAIN.map((l) => (
        <Link key={l.href} href={l.href} className={cls(l.href)}>
          {l.label}
        </Link>
      ))}
      <div className="grp">Tài khoản</div>
      <Link href="/ket-noi" className={cls("/ket-noi")}>
        Kết nối shop
      </Link>
    </>
  );
}
