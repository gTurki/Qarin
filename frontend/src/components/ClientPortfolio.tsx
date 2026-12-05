"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { quoteStage } from "@/lib/insurer";
import type { Quote, Rfq } from "@/lib/types";
import { cx } from "./ui";

/**
 * Insurer view of its current clients' policy performance (clients shown anonymously), from the team design.
 * Demo data; in production it is built from the claims data of policies won on the platform.
 */
const MONTHS = ["يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const PREMIUMS = [683, 683, 683, 683, 683, 683];
const CLAIMS = [430, 470, 510, 540, 560, 510];
const CLIENTS: [string, number, number, number][] = [
  ["عميل 1 · مقاولات", 412, 1820000, 1310000],
  ["عميل 2 · تجزئة", 268, 1150000, 1260000],
  ["عميل 3 · صناعة", 190, 960000, 540000],
  ["عميل 4 · تقنية", 96, 610000, 280000],
  ["عميل 5 · تعليم", 325, 1420000, 1110000],
  ["عميل 6 · لوجستيات", 505, 2240000, 1590000],
];
const fmt = (n: number) => n.toLocaleString("en-US");

export function ClientPortfolio() {
  const premium = CLIENTS.reduce((s, c) => s + c[2], 0);
  const claims = CLIENTS.reduce((s, c) => s + c[3], 0);
  const max = 700;

  return (
    <>
      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <Tile label="عدد العملاء" value={String(CLIENTS.length)} />
        <Tile label="إجمالي الأقساط السنوية" value={fmt(premium)} />
        <Tile label="إجمالي المطالبات" value={fmt(claims)} />
        <Tile label="نسبة الخسارة الإجمالية" value={`${Math.round((claims / premium) * 100)}%`} />
      </div>

      <section className="flex flex-col gap-3.5 rounded-[14px] border border-line bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-bold">الأقساط مقابل المطالبات، آخر 6 أشهر (بآلاف الريالات)</span>
          <div className="flex gap-4 text-sm">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-[#257de0]" />الأقساط</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-[#f47230]" />المطالبات</span>
          </div>
        </div>
        <div className="flex h-[250px] items-end justify-around gap-3 border-b border-line-strong pt-6">
          {MONTHS.map((m, i) => (
            <div key={m} className="flex h-[210px] items-end gap-[3px]">
              <Bar value={PREMIUMS[i]} max={max} color="#257de0" label={i === 5} title={`${m} · الأقساط: ${PREMIUMS[i]} ألف`} />
              <Bar value={CLAIMS[i]} max={max} color="#f47230" label={i === 5} title={`${m} · المطالبات: ${CLAIMS[i]} ألف`} />
            </div>
          ))}
        </div>
        <div className="flex justify-around text-[13px] text-muted">{MONTHS.map((m) => <span key={m}>{m}</span>)}</div>
      </section>

      <section className="overflow-hidden rounded-[14px] border border-line bg-white">
        <div className="px-5 py-4 font-bold">أداء كل عميل</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr>{["العميل", "المؤمّن عليهم", "الأقساط (ر.س)", "المطالبات (ر.س)", "نسبة الخسارة", "التقييم"].map((h, i) => (
                <th key={h} className={cx("whitespace-nowrap border-b border-line bg-[#F7F6F2] px-3.5 py-3 text-right text-[13px] font-semibold text-muted", i === 1 && "text-center", i === 4 && "min-w-[200px]")}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {CLIENTS.map(([name, members, p, c]) => {
                const ratio = Math.round((c / p) * 100);
                const tone = ratio > 100 ? "bg-down-bg text-down" : ratio >= 75 ? "bg-ask-bg text-ask" : "bg-ok-bg text-ok";
                return (
                  <tr key={name} className="hover:bg-paper">
                    <td className="border-b border-[#EEECE6] px-3.5 py-3 text-sm font-semibold">{name}</td>
                    <td className="border-b border-[#EEECE6] px-3.5 py-3 text-center text-sm">{fmt(members)}</td>
                    <td className="border-b border-[#EEECE6] px-3.5 py-3 text-sm">{fmt(p)}</td>
                    <td className="border-b border-[#EEECE6] px-3.5 py-3 text-sm">{fmt(c)}</td>
                    <td className="border-b border-[#EEECE6] px-3.5 py-3 text-sm">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 flex-1 overflow-hidden rounded bg-gray-bg">
                          <div className="h-2 rounded" style={{ width: `${(Math.min(ratio, 120) / 120) * 100}%`, background: ratio > 100 ? "#9B2C20" : "#257de0" }} />
                        </div>
                        <span className="min-w-[42px] font-bold">{ratio}%</span>
                      </div>
                    </td>
                    <td className="border-b border-[#EEECE6] px-3.5 py-3 text-sm">
                      <span className={cx("rounded-full px-[11px] py-[3px] text-[13px] font-semibold", tone)}>{ratio > 100 ? "مرتفع" : ratio >= 75 ? "مراقبة" : "جيد"}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 text-[13px] text-muted">التقييم: أقل من 75% جيد، من 75% إلى 100% مراقبة، وأكثر من 100% مرتفع.</div>
      </section>
    </>
  );
}

function Bar({ value, max, color, label, title }: { value: number; max: number; color: string; label: boolean; title: string }) {
  return (
    <div title={title} className="flex flex-col items-center justify-end gap-0.5">
      {label && <span className="text-xs">{value}</span>}
      <div className="w-[26px] rounded-t" style={{ height: Math.round((value / max) * 180), background: color }} />
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="text-[26px] font-bold">{value}</div>
    </div>
  );
}

/** The insurer's own activity on the platform (live data), shown under the portfolio as in the design. */
export function PlatformActivity() {
  const [k, setK] = useState<{ open: number; committed: number; sent: number; won: number; decided: number } | null>(null);
  useEffect(() => {
    Promise.all([api<Rfq[]>("/insurer/rfqs"), api<Rfq[]>("/insurer/pricing"), api<Quote[]>("/insurer/quotes")])
      .then(([open, pricing, quotes]) => {
        const qs = quotes.filter((q) => q.status !== "WITHDRAWN").map(quoteStage);
        const won = qs.filter((s) => s === "won" || s === "partial").length;
        setK({ open: open.filter((r) => !r.pricingStarted).length, committed: pricing.length + qs.length, sent: qs.length, won, decided: won + qs.filter((s) => s === "lost").length });
      })
      .catch(() => {});
  }, []);
  if (!k) return null;
  const pct = (a: number, b: number) => `${b ? Math.round((a / b) * 100) : 0}%`;
  return (
    <section className="flex flex-col gap-3">
      <span className="text-lg font-bold">نشاطكم على المنصة</span>
      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <Tile label="الطلبات المتاحة حاليًا" value={String(k.open)} />
        <Tile label="الطلبات الملتزم بتسعيرها" value={String(k.committed)} />
        <Tile label="نسبة تقديم العروض بعد الالتزام" value={pct(k.sent, k.committed)} />
        <Tile label="نسبة الفوز من الطلبات المحسومة" value={pct(k.won, k.decided)} />
      </div>
    </section>
  );
}
