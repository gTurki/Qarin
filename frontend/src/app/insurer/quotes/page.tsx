"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, money } from "@/lib/format";
import { STAGES, chip, dayText, daysUntil, pricingStage, quoteStage, type Stage, useNow } from "@/lib/insurer";
import type { Quote, Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Button, Spinner, cx } from "@/components/ui";

type Row = { key: string; stage: Stage; rfqId: number; ref: string; sub: string; members: number; classes: number | null; total: number | null; time: string; q: Quote | null };

const TABS: { id: string; label: string; match: (s: Stage) => boolean }[] = [
  { id: "all", label: "الكل", match: () => true },
  { id: "pricing", label: "قيد التسعير", match: (s) => s === "pricing" },
  { id: "submitted", label: "بانتظار قرار العميل", match: (s) => s === "submitted" },
  { id: "won", label: "تم الاختيار", match: (s) => s === "won" || s === "partial" },
  { id: "lost", label: "لم يتم الاختيار", match: (s) => s === "lost" },
  { id: "att", label: "تحتاج متابعة", match: (s) => s === "revision" || s === "expired" },
];

/** Every request this insurer committed to, and where it stands. */
export default function Tracking() {
  const { ready } = useRequireRole(["INSURER"]);
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [pricing, setPricing] = useState<Rfq[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [tab, setTab] = useState("all");
  const now = useNow();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    api<Quote[]>("/insurer/quotes").then(setQuotes).catch((e) => setError(e.message));
    api<Rfq[]>("/insurer/pricing").then(setPricing).catch(() => {});
    api<Rfq[]>("/insurer/rfqs").then((rs) => setOpenCount(rs.filter((r) => !r.pricingStarted).length)).catch(() => {});
  }, [ready]);

  const counts = { "/insurer": openCount, "/insurer/quotes": pricing.length };
  if (!quotes) return <Shell ready={ready} counts={counts}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;

  const rows: Row[] = [
    ...pricing.map((r) => {
      const stage = pricingStage(r, now);
      return { key: `p${r.id}`, stage, rfqId: r.id, ref: r.reference, sub: [r.sector, r.city].filter(Boolean).join(" · "), members: r.totalMembers,
        classes: r.classes.length, total: null, time: stage === "expired" ? "انتهت المهلة" : `متبقي ${dayText(daysUntil(r.pricingDueOn, now))}`, q: null };
    }),
    ...quotes.filter((q) => q.status !== "WITHDRAWN").map((q) => {
      const stage = quoteStage(q);
      const time = stage === "revision" ? (q.negotiationRequested ? "طلب العميل مفاوضة" : `العميل حدّث طلبه لنسخة ${q.currentRevision}`)
        : stage === "submitted" ? `أُرسل ${date(q.submittedAt)}`
        : stage === "partial" ? `اختار العميل عرضكم لـ ${q.pickedClasses} من ${q.totalClasses} فئات`
        : stage === "won" ? "اختار العميل عرضكم" : "اختار العميل عرضًا آخر";
      return { key: `q${q.id}`, stage, rfqId: q.rfqId, ref: q.rfqReference, sub: q.companyName, members: q.currentMembers, classes: q.totalClasses,
        total: q.totalPremium, time, q };
    }),
  ];
  const count = (m: (s: Stage) => boolean) => rows.filter((r) => m(r.stage)).length;
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const shown = rows.filter((r) => current.match(r.stage));
  const won = count((s) => s === "won" || s === "partial");
  const decided = won + count((s) => s === "lost");
  const sent = rows.filter((r) => r.q).length;

  const stats: { tab: string; label: string; tone: keyof typeof chip; n: number }[] = [
    { tab: "pricing", label: "قيد التسعير", tone: "amber", n: count((s) => s === "pricing") },
    { tab: "submitted", label: "بانتظار قرار العميل", tone: "blue", n: count((s) => s === "submitted") },
    { tab: "won", label: "تم الاختيار", tone: "green", n: won },
    { tab: "lost", label: "لم يتم الاختيار", tone: "gray", n: count((s) => s === "lost") },
    { tab: "att", label: "تحتاج متابعة", tone: "red", n: count((s) => s === "revision" || s === "expired") },
  ];

  return (
    <Shell ready={ready} counts={counts}>
      <PageHeader title="تتبع الطلبات" sub="كل طلب التزمتم بتسعيره وحالته الحالية." />
      {error && <Alert>{error}</Alert>}

      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
        {stats.map((c) => (
          <button key={c.tab} onClick={() => setTab(c.tab)}
            className={cx("flex flex-col gap-1.5 rounded-[14px] border bg-white px-[18px] py-4 text-right transition hover:border-brand", tab === c.tab ? "border-brand" : "border-line")}>
            <span className={cx("self-start rounded-full px-[11px] py-[3px] text-[13px] font-semibold", chip[c.tone])}>{c.label}</span>
            <span className="text-[32px] font-bold leading-tight">{c.n}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cx("min-h-11 rounded-full border px-[15px] py-2 text-sm", tab === t.id ? "border-ink bg-ink text-white" : "border-[#D5D2C8] bg-white text-ink-soft hover:border-brand")}>
            {t.label} ({count(t.match)})
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-[14px] border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr><Th>الطلب</Th><Th center>المؤمّن عليهم</Th><Th center>الفئات</Th><Th>إجمالي عرضي (ر.س)</Th><Th>المهلة / آخر تحديث</Th><Th>الحالة</Th><Th>{""}</Th></tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const st = STAGES[r.stage];
                const act = r.stage === "pricing" ? "رفع العرض" : r.stage === "revision" ? "تحديث العرض" : "استعراض";
                return (
                  <tr key={r.key} className="hover:bg-paper">
                    <Td><div className="font-bold" dir="ltr" style={{ textAlign: "right" }}>{r.ref}</div><div className="text-[13px] text-muted">{r.sub}</div></Td>
                    <Td center>{r.members}</Td>
                    <Td center>{r.classes ?? "—"}</Td>
                    <Td>{r.total ? money(Math.round(r.total)) : "—"}</Td>
                    <Td>{r.time}</Td>
                    <Td><span className={cx("whitespace-nowrap rounded-full px-[11px] py-[3px] text-[13px] font-semibold", chip[st.tone])}>{st.label}</span></Td>
                    <Td left><Link href={`/insurer/rfqs/${r.rfqId}`}><Button variant={r.stage === "pricing" || r.stage === "revision" ? "primary" : "outline"}>{act}</Button></Link></Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && <div className="p-7 text-center text-muted">لا توجد طلبات في هذه الحالة.</div>}
      </section>

      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <Kpi label="طلبات متاحة الآن" value={openCount} />
        <Kpi label="طلبات التزمتم بها" value={rows.length} />
        <Kpi label="نسبة رفع العرض بعد الالتزام" value={`${rows.length ? Math.round((sent / rows.length) * 100) : 0}%`} />
        <Kpi label="نسبة الفوز بين الطلبات المحسومة" value={`${decided ? Math.round((won / decided) * 100) : 0}%`} />
      </div>
    </Shell>
  );
}

function Th({ children, center }: { children: ReactNode; center?: boolean }) {
  return <th className={cx("whitespace-nowrap border-b border-line bg-[#F7F6F2] px-3.5 py-3 text-[13px] font-semibold text-muted", center ? "text-center" : "text-right")}>{children}</th>;
}

function Td({ children, center, left }: { children: ReactNode; center?: boolean; left?: boolean }) {
  return <td className={cx("border-b border-[#EEECE6] px-3.5 py-3 text-sm", center && "text-center", left && "text-left")}>{children}</td>;
}

function Kpi({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="text-[26px] font-bold">{value}</div>
    </div>
  );
}
