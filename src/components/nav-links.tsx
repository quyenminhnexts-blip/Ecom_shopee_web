"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [
  { href: "/", label: "Tổng quan" },
  { href: "/phan-tich", label: "Phân tích" },
  { href: "/hang-hoan", label: "Hàng hoàn" },
  { href: "/muc-tieu", label: "Mục tiêu" },
  { href: "/quang-cao-tu-dong", label: "Quảng cáo" },
  { href: "/flash-sale", label: "Flash Sale" },
  { href: "/ket-noi", label: "Kết nối" },
];

export function NavLinks({ badges = {} }: { badges?: Record<string, number> }) {
  const path = usePathname();
  return (
    <div className="pills">
      {MAIN.map((l) => (
        <Link key={l.href} href={l.href} className={path === l.href ? "on" : undefined}>
          {l.label}
          {badges[l.href] ? (
            <span className="nb" title="Việc đang chờ bạn">
              {badges[l.href]}
            </span>
          ) : null}
        </Link>
      ))}
    </div>
  );
}
