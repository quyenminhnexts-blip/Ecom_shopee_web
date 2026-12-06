"use client";

import Link from "next/link";
import { useState } from "react";
import type { Notice } from "@/lib/mock/notifications";

/** Chuông thông báo: tab Tất cả / Cần xử lý, xếp Gấp trước Nên xem. */
export function Bell({ notices }: { notices: Notice[] }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "action">("all");
  const [read, setRead] = useState<Set<string>>(new Set());
  const unread = notices.filter((n) => !read.has(n.id));
  const shown = notices.filter((n) => tab === "all" || n.action).sort((a, b) => (a.level === b.level ? 0 : a.level === "Gấp" ? -1 : 1));
  return (
    <div className="bell">
      <button className="btn" aria-label={`Thông báo, ${unread.length} chưa xem`} aria-expanded={open} onClick={() => setOpen(!open)}>
        🔔{unread.length > 0 && <span className="badge">{unread.length}</span>}
      </button>
      {open && (
        <div className="bell-pop" role="dialog" aria-label="Thông báo">
          <div className="top" style={{ marginBottom: 6 }}>
            <b>Thông báo</b>
            <button className="link" onClick={() => setRead(new Set(notices.map((n) => n.id)))}>
              Đánh dấu đã xem
            </button>
          </div>
          <div className="tabs" style={{ marginBottom: 6 }}>
            <button className={tab === "all" ? "tab on" : "tab"} onClick={() => setTab("all")}>
              Tất cả <span className="badge">{unread.length}</span>
            </button>
            <button className={tab === "action" ? "tab on" : "tab"} onClick={() => setTab("action")}>
              Cần xử lý <span className="badge">{unread.filter((n) => n.action).length}</span>
            </button>
          </div>
          {shown.map((n) => (
            <Link
              key={n.id}
              href={n.href}
              className={`notice ${read.has(n.id) ? "read" : ""}`}
              onClick={() => {
                setRead(new Set([...read, n.id]));
                setOpen(false);
              }}
            >
              <span className="top" style={{ margin: 0, alignItems: "start" }}>
                <b>{n.title}</b>
                <span className={`tag ${n.level === "Gấp" ? "t-bad" : "t-warn"}`}>{n.level}</span>
              </span>
              <span className="sm mut">{n.body}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
