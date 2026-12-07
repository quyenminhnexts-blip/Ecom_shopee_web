import { Suspense } from "react";
import { io } from "next/cache";
import { NOTICES } from "@/lib/mock/notifications";
import { formatVnTime } from "@/lib/time";
import { Bell } from "./bell";

/** Thanh trên cùng: giờ cập nhật số liệu và chuông thông báo. */
export function TopBar() {
  return (
    <div className="topbar">
      <Suspense fallback={<span className="pill">Đang cập nhật…</span>}>
        <Updated />
      </Suspense>
      <div data-island="bell">
        <Bell notices={NOTICES} />
      </div>
    </div>
  );
}

async function Updated() {
  await io();
  return (
    <span className="pill">
      <span className="dot live" /> Cập nhật {formatVnTime(new Date())}
    </span>
  );
}
