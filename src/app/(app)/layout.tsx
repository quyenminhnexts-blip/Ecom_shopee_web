import { Suspense } from "react";
import { Nav } from "@/components/nav";

/** Khung có menu cho mọi màn hình sau khi đăng nhập. Trang đăng nhập nằm ngoài khung này. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <Suspense fallback={<nav className="nav" />}>
        <Nav />
      </Suspense>
      <main>{children}</main>
    </div>
  );
}
