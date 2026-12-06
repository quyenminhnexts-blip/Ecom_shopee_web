"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [{ href: "/", label: "Tổng quan" }];
const SOON = ["Phân tích", "Hàng hoàn", "Quảng cáo tự động", "Flash Sale"];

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
      {SOON.map((s) => (
        <span key={s} className="soon" aria-disabled="true">
          {s} <small>sắp có</small>
        </span>
      ))}
      <div className="grp">Tài khoản</div>
      <Link href="/ket-noi" className={cls("/ket-noi")}>
        Kết nối shop
      </Link>
    </>
  );
}
