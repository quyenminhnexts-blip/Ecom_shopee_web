"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const MAIN: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/", label: "Tổng quan", icon: icon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />) },
  { href: "/phan-tich", label: "Phân tích", icon: icon(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />) },
  { href: "/hang-hoan", label: "Hàng hoàn", icon: icon(<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />) },
  { href: "/muc-tieu", label: "Mục tiêu & giá vốn", icon: icon(<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01" />) },
  { href: "/quang-cao-tu-dong", label: "Quảng cáo tự động", icon: icon(<path d="M13 2L4 14h7l-1 8 9-12h-7z" />) },
  { href: "/flash-sale", label: "Flash Sale", icon: icon(<path d="M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M9 2h6" />) },
];

export function NavLinks({ badges = {} }: { badges?: Record<string, number> }) {
  const path = usePathname();
  const cls = (href: string) => (path === href ? "on" : undefined);
  return (
    <>
      <div className="grp">Shop của bạn</div>
      {MAIN.map((l) => (
        <Link key={l.href} href={l.href} className={cls(l.href)}>
          {l.icon}
          {l.label}
          {badges[l.href] ? (
            <span className="nb" title="Việc đang chờ bạn">
              {badges[l.href]}
            </span>
          ) : null}
        </Link>
      ))}
      <div className="grp">Tài khoản</div>
      <Link href="/ket-noi" className={cls("/ket-noi")}>
        {icon(<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />)}
        Kết nối shop
      </Link>
    </>
  );
}
