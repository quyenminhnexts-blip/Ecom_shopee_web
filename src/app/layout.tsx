import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { Suspense } from "react";
import { Nav } from "@/components/nav";
import { TopBar } from "@/components/topbar";
import "./globals.css";

const font = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "ShopOps — Vận hành shop Shopee",
  description: "Số liệu doanh thu và quảng cáo của shop Shopee",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={font.variable}>
      <body>
        <div className="app">
          <Suspense fallback={<nav className="nav" />}>
            <Nav />
          </Suspense>
          <main>
            <TopBar />
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
