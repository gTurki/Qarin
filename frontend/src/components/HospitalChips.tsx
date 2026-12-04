"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Hospital } from "@/lib/types";
import { Input, cx } from "./ui";

/** Requested hospitals as removable chips, with a search box over the unified hospital list. */
export function HospitalChips({ all, selected, onChange, required, title = "الشبكة: المستشفيات المطلوبة", hint = "شركة التأمين تختار الشبكة اللي تغطي هالمستشفيات، وتأكد كل مستشفى في عرضها." }: {
  all: Hospital[]; selected: number[]; onChange: (ids: number[]) => void; required?: number[]; title?: string; hint?: string;
}) {
  const [q, setQ] = useState("");
  const byId = new Map(all.map((h) => [h.id, h]));
  const req = new Set(required ?? []);
  const matches = q.trim()
    ? all.filter((h) => !selected.includes(h.id) && (h.nameAr.includes(q) || h.nameEn.toLowerCase().includes(q.toLowerCase()) || h.city.includes(q))).slice(0, 8)
    : [];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="text-[15px] font-bold">{title}</div>
      <div className="flex flex-wrap gap-2">
        {selected.length === 0 && <span className="text-sm text-muted">ما اخترتوا مستشفيات بعد.</span>}
        {selected.map((id) => {
          const h = byId.get(id);
          return (
            <span key={id} className={cx("inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm", req.has(id) ? "bg-ok-bg text-ok" : "bg-mint text-brand-dark")}>
              {req.has(id) && "✓ "}{h ? `${h.nameAr}` : `#${id}`}
              <button type="button" aria-label="حذف" className="text-base leading-none" onClick={() => onChange(selected.filter((x) => x !== id))}><X size={14} /></button>
            </span>
          );
        })}
        {[...req].filter((id) => !selected.includes(id)).map((id) => (
          <button key={id} type="button" onClick={() => onChange([...selected, id])}
            className="inline-flex items-center gap-2 rounded-full bg-down-bg px-3 py-2 text-sm text-down" title="مطلوب من العميل: اضغط للإضافة">
            ✗ {byId.get(id)?.nameAr ?? id} · مطلوب ومو في قائمتكم
          </button>
        ))}
      </div>
      <div className="relative">
        <Input placeholder="ابحث عن مستشفى باسمه أو مدينته وأضفه…" value={q} onChange={(e) => setQ(e.target.value)} />
        {matches.length > 0 && (
          <div className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-lg border border-line bg-white shadow-lg">
            {matches.map((h) => (
              <button key={h.id} type="button" className="flex w-full items-center justify-between px-3 py-2 text-right text-sm hover:bg-mint-soft"
                onClick={() => { onChange([...selected, h.id]); setQ(""); }}>
                <span>{h.nameAr} <span className="text-xs text-muted" dir="ltr">{h.nameEn}</span></span>
                <span className="text-xs text-muted">{h.city}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {hint && <div className="text-[13px] text-muted">{hint}</div>}
    </div>
  );
}
