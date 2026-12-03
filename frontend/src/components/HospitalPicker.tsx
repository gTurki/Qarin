"use client";

import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import type { Hospital } from "@/lib/types";
import { Badge, Input, Select, cx } from "./ui";

const tierLabel: Record<number, string> = { 1: "فئة أولى", 2: "فئة ثانية", 3: "فئة ثالثة", 4: "حكومي/أساسي" };

/**
 * Picks hospitals from the unified list. `required` marks hospitals the client asked for,
 * so an insurer sees at a glance which ones it is dropping.
 */
export function HospitalPicker({
  all,
  selected,
  onChange,
  required,
}: {
  all: Hospital[];
  selected: number[];
  onChange: (ids: number[]) => void;
  required?: number[];
}) {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const cities = useMemo(() => Array.from(new Set(all.map((h) => h.city))), [all]);
  const req = new Set(required ?? []);
  const sel = new Set(selected);

  const list = all
    .filter((h) => !city || h.city === city)
    .filter((h) => !q || h.nameAr.includes(q) || h.nameEn.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(req.has(b.id)) - Number(req.has(a.id)));

  const toggle = (id: number) => onChange(sel.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute right-3 top-2.5 text-slate-400" />
          <Input placeholder="ابحث باسم المستشفى" className="pr-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-44" value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">كل المدن</option>
          {cities.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Badge tone="teal">{selected.length} مختار</Badge>
      </div>
      <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
        {list.map((h) => {
          const on = sel.has(h.id);
          const missing = req.has(h.id) && !on;
          return (
            <button
              type="button"
              key={h.id}
              onClick={() => toggle(h.id)}
              className={cx(
                "flex items-center gap-3 rounded-xl border p-3 text-right text-sm transition",
                on ? "border-brand bg-mint" : "border-slate-200 bg-white hover:border-slate-300",
                missing && "border-red-400 bg-red-50",
              )}
            >
              <span className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-md border", on ? "border-brand bg-brand text-white" : "border-slate-300")}>
                {on && <Check size={14} />}
              </span>
              <span className="flex-1">
                <span className="block font-medium text-ink">{h.nameAr}</span>
                <span className="block text-xs text-slate-500" dir="ltr">{h.nameEn}</span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <span className="text-xs text-slate-500">{h.city}</span>
                {req.has(h.id) ? <Badge tone={on ? "green" : "red"}>{on ? "مطلوب" : "مطلوب - غير مشمول"}</Badge> : <span className="text-[10px] text-slate-400">{tierLabel[h.tier]}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
