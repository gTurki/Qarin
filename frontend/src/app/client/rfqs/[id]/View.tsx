"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, Award, CheckCircle2, Printer, Send, Sparkles, XCircle } from "lucide-react";
import { api, post } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, money, roomLabels } from "@/lib/format";
import type { CellStatus, Comparison, QuoteComparison, Rfq, Summary } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Badge, Button, Card, Empty, Spinner, cx } from "@/components/ui";

const cellTone: Record<CellStatus, string> = {
  MATCH: "text-slate-700",
  BETTER: "bg-emerald-50 text-emerald-800",
  WORSE: "bg-red-50 text-red-700 font-semibold",
  MISSING: "bg-red-50 text-red-700 font-semibold",
};

export default function RfqPage() {
  const { id } = useParams<{ id: string }>();
  const { ready } = useRequireRole(["CLIENT", "BROKER"]);
  const [data, setData] = useState<Comparison | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeClass, setActiveClass] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Comparison>(`/client/rfqs/${id}/comparison`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function action(path: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await post<Rfq>(`/client/rfqs/${id}/${path}`);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function loadSummary() {
    setSummaryBusy(true);
    try {
      setSummary(await api<Summary>(`/client/rfqs/${id}/summary`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSummaryBusy(false);
    }
  }

  if (!data) {
    return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;
  }

  const { rfq, quotes } = data;
  const cheapest = quotes.find((q) => q.quoteId === data.cheapestTotalQuoteId);
  const recommended = quotes.find((q) => q.quoteId === data.recommendedQuoteId);
  const trap = cheapest && recommended && cheapest.quoteId !== recommended.quoteId && cheapest.redFlags > 0;
  const cls = rfq.classes[activeClass];

  return (
    <Shell ready={ready}>
      <PageHeader
        title={rfq.title}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={rfq.status} />
            <span dir="ltr">{rfq.reference}</span> · {rfq.companyName} · {rfq.totalMembers} عضو · آخر موعد {date(rfq.deadline)}
          </span>
        }
        actions={
          <>
            {rfq.status === "DRAFT" && <Button disabled={busy} onClick={() => action("publish")}><Send size={16} /> إرسال لكل شركات التأمين</Button>}
            {rfq.status === "OPEN" && quotes.length > 0 && (
              <Button variant="secondary" disabled={busy} onClick={() => action("close", "إغلاق الطلب يوقف استقبال عروض جديدة. متابعة؟")}>إغلاق استقبال العروض</Button>
            )}
            <Button variant="secondary" onClick={() => window.print()}><Printer size={16} /> طباعة المقارنة</Button>
          </>
        }
      />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      {quotes.length === 0 ? (
        <Empty title={rfq.status === "DRAFT" ? "الطلب مسودة" : "بانتظار عروض شركات التأمين"}>
          {rfq.status === "DRAFT" ? "أرسل الطلب ليصل لكل شركات التأمين المشاركة." : "تظهر المقارنة هنا تلقائياً عند وصول أول عرض."}
        </Empty>
      ) : (
        <>
          <div className={cx("mb-6 flex items-start gap-3 rounded-2xl p-5", trap ? "border-2 border-red-300 bg-red-50 text-red-900" : "bg-mint text-ink")}>
            {trap ? <AlertTriangle className="mt-0.5 shrink-0 text-red-600" /> : <CheckCircle2 className="mt-0.5 shrink-0 text-brand" />}
            <div className="text-base font-semibold leading-relaxed">{data.headlineAr}</div>
          </div>

          <div className="mb-8 grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(quotes.length, 4)}, minmax(0, 1fr))` }}>
            {quotes.map((q) => (
              <QuoteCard
                key={q.quoteId}
                q={q}
                cheapest={q.quoteId === data.cheapestTotalQuoteId}
                cheapestPerMember={q.quoteId === data.cheapestPerMemberQuoteId}
                recommended={q.quoteId === data.recommendedQuoteId}
                canAward={rfq.status === "OPEN" || rfq.status === "CLOSED"}
                onAward={() => action(`award/${q.quoteId}`, `ترسية الطلب على ${q.insurer.nameAr}؟ سيتم إبلاغ بقية الشركات برفض عروضها.`)}
                busy={busy}
              />
            ))}
          </div>

          <Card className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-bold text-ink"><Sparkles size={18} className="text-amber" /> الملخص الذكي</h2>
              {!summary && <Button variant="dark" disabled={summaryBusy} onClick={loadSummary}>{summaryBusy ? "جاري التحليل..." : "حلّل العروض"}</Button>}
              {summary && <Badge tone="teal">{summary.source === "MODEL" ? "نموذج قارِن" : summary.source === "CLAUDE" ? "Claude" : "قواعد المطابقة"}</Badge>}
            </div>
            {summary && <div className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700">{summary.textAr}</div>}
          </Card>

          <Card className="mb-6 overflow-x-auto p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4">
              <h2 className="ml-4 font-bold text-ink">المقارنة التفصيلية</h2>
              {rfq.classes.map((c, i) => (
                <button key={c.id} onClick={() => setActiveClass(i)}
                  className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", i === activeClass ? "bg-ink text-white" : "bg-slate-100 text-ink")}>
                  {c.name} <span className="text-xs opacity-70">({c.totalMembers})</span>
                </button>
              ))}
            </div>
            {cls && <ClassMatrix quotes={quotes} classId={cls.id} />}
          </Card>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {quotes.map((q) => (
              <Card key={q.quoteId}>
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-bold" style={{ color: q.insurer.color }}>{q.insurer.nameAr}</span>
                  <span className="text-xs text-slate-500">{q.flags.length} ملاحظة</span>
                </div>
                <ul className="space-y-2 text-sm">
                  {q.flags.length === 0 && <li className="text-emerald-700">مطابق للطلب بالكامل</li>}
                  {q.flags.map((f, i) => (
                    <li key={i} className={cx("flex gap-2 rounded-lg px-2 py-1.5",
                      f.severity === "RED" ? "bg-red-50 text-red-800" : f.severity === "ORANGE" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800")}>
                      {f.severity === "GREEN" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
                      <span>{f.className && <b>{f.className}: </b>}{f.messageAr}</span>
                    </li>
                  ))}
                </ul>
                {q.notes && <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">ملاحظة الشركة: {q.notes}</p>}
              </Card>
            ))}
          </div>
        </>
      )}

      {quotes.length === 0 && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {rfq.classes.map((c) => (
            <Card key={c.id}>
              <div className="mb-2 font-bold text-ink">{c.name} · {c.totalMembers} عضو</div>
              <div className="text-sm text-slate-600">
                {roomLabels[c.benefits.roomType ?? "SHARED"]} · أسنان {money(c.benefits.dentalLimit)} · نظارات {money(c.benefits.opticalLimit)} · تحمل {c.benefits.opCopayPercent}%
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {c.hospitals.map((h) => <Badge key={h.id} tone="teal">{h.nameAr}</Badge>)}
              </div>
            </Card>
          ))}
        </div>
      )}
    </Shell>
  );
}

function QuoteCard({ q, cheapest, cheapestPerMember, recommended, canAward, onAward, busy }: {
  q: QuoteComparison; cheapest: boolean; cheapestPerMember: boolean; recommended: boolean;
  canAward: boolean; onAward: () => void; busy: boolean;
}) {
  const fewer = q.coveredMembers < q.requestedMembers;
  return (
    <div className={cx("relative flex flex-col rounded-2xl border-2 bg-white p-5",
      q.awarded ? "border-sky-500" : recommended ? "border-brand" : q.redFlags > 0 ? "border-red-300" : "border-slate-200")}>
      <div className="mb-3 flex flex-wrap gap-1">
        {q.awarded && <Badge tone="blue"><Award size={12} /> تمت الترسية</Badge>}
        {recommended && <Badge tone="green">الموصى به</Badge>}
        {cheapest && <Badge tone="amber">الأرخص بالإجمالي</Badge>}
        {cheapestPerMember && <Badge tone="slate">الأقل للعضو</Badge>}
      </div>
      <div className="text-lg font-bold" style={{ color: q.insurer.color }}>{q.insurer.nameAr}</div>
      <div className="mt-4 text-3xl font-bold text-ink">{money(q.perMember)}</div>
      <div className="text-xs text-slate-500">ريال للعضو (قبل الضريبة)</div>
      <dl className="mt-4 space-y-1.5 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500">الإجمالي شامل الضريبة</dt><dd className="font-semibold">{money(q.totalWithVat)}</dd></div>
        <div className="flex justify-between">
          <dt className="text-slate-500">الأعضاء المؤمَّنون</dt>
          <dd className={cx("font-semibold", fewer && "text-red-600")}>{q.coveredMembers} / {q.requestedMembers}</dd>
        </div>
        <div className="flex justify-between"><dt className="text-slate-500">نسبة المطابقة</dt><dd className="font-semibold">{q.complianceScore}%</dd></div>
      </dl>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={cx("h-full", q.complianceScore === 100 ? "bg-brand" : q.complianceScore >= 90 ? "bg-amber" : "bg-danger")} style={{ width: `${q.complianceScore}%` }} />
      </div>
      <div className="mt-3 flex gap-2 text-xs">
        {q.redFlags > 0 ? <Badge tone="red"><XCircle size={12} /> {q.redFlags} نقص جوهري</Badge> : <Badge tone="green"><CheckCircle2 size={12} /> بدون نواقص</Badge>}
        {q.orangeFlags > 0 && <Badge tone="amber">{q.orangeFlags} تنبيه</Badge>}
      </div>
      {canAward && (
        <Button variant={recommended ? "primary" : "secondary"} className="no-print mt-4" disabled={busy} onClick={onAward}>
          ترسية على هذا العرض
        </Button>
      )}
    </div>
  );
}

function ClassMatrix({ quotes, classId }: { quotes: QuoteComparison[]; classId: number }) {
  const rows = quotes.map((q) => ({ q, c: q.classes.find((c) => c.rfqClassId === classId) }));
  const first = rows.find((r) => r.c)?.c;
  if (!first) return <div className="p-6 text-sm text-slate-500">لا توجد بيانات لهذه الفئة.</div>;

  const requestedHospitals = first.hospitals.filter((h) => h.requested);
  const extras = new Map<number, string>();
  rows.forEach(({ c }) => c?.hospitals.filter((h) => !h.requested).forEach((h) => extras.set(h.hospitalId, h.nameAr)));

  return (
    <table className="w-full min-w-[720px] text-sm">
      <thead>
        <tr className="bg-slate-50 text-right">
          <th className="w-56 p-3 font-semibold text-slate-600">البند</th>
          <th className="p-3 font-semibold text-ink">المطلوب</th>
          {rows.map(({ q, c }) => (
            <th key={q.quoteId} className="p-3">
              <div className="font-bold" style={{ color: q.insurer.color }}>{q.insurer.nameAr}</div>
              <div className="text-xs font-normal text-slate-500">اسم الشبكة لديهم: <span dir="ltr">{c?.networkName ?? "—"}</span></div>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <Section title="المستشفيات (مقارنة بالاسم، لا باسم الشبكة)" span={rows.length + 2} />
        {requestedHospitals.map((h) => (
          <tr key={h.hospitalId} className="border-t border-slate-100">
            <td className="p-3">{h.nameAr}<div className="text-xs text-slate-400" dir="ltr">{h.nameEn}</div></td>
            <td className="p-3"><Badge tone="teal">مطلوب</Badge></td>
            {rows.map(({ q, c }) => {
              const ok = c?.hospitals.find((x) => x.hospitalId === h.hospitalId)?.included;
              return (
                <td key={q.quoteId} className={cx("p-3", !ok && "bg-red-100")}>
                  {ok ? <CheckCircle2 className="text-brand" size={20} /> : <span className="flex items-center gap-1 font-bold text-red-700"><XCircle size={20} /> غير مشمول</span>}
                </td>
              );
            })}
          </tr>
        ))}
        {[...extras].map(([hid, name]) => (
          <tr key={hid} className="border-t border-slate-100">
            <td className="p-3 text-slate-500">{name}</td>
            <td className="p-3 text-xs text-slate-400">غير مطلوب</td>
            {rows.map(({ q, c }) => (
              <td key={q.quoteId} className="p-3">
                {c?.hospitals.some((x) => x.hospitalId === hid) ? <Badge tone="green">إضافة</Badge> : <span className="text-slate-300">—</span>}
              </td>
            ))}
          </tr>
        ))}

        <Section title="المنافع" span={rows.length + 2} />
        {first.benefits.map((b, idx) => (
          <tr key={b.key} className="border-t border-slate-100">
            <td className="p-3">{b.labelAr}</td>
            <td className="p-3 font-medium text-ink">{b.requested}</td>
            {rows.map(({ q, c }) => {
              const cell = c?.benefits[idx];
              return <td key={q.quoteId} className={cx("p-3", cell && cellTone[cell.status])}>{cell?.offered ?? "—"}</td>;
            })}
          </tr>
        ))}

        <Section title="الأعضاء والسعر" span={rows.length + 2} />
        <tr className="border-t border-slate-100">
          <td className="p-3">الأعضاء المؤمَّنون</td>
          <td className="p-3 font-medium">{first.requestedMembers}</td>
          {rows.map(({ q, c }) => (
            <td key={q.quoteId} className={cx("p-3 font-semibold", c && c.coveredMembers < c.requestedMembers && "bg-red-100 text-red-700")}>{c?.coveredMembers ?? "—"}</td>
          ))}
        </tr>
        <tr className="border-t border-slate-100">
          <td className="p-3">قسط الفئة (قبل الضريبة)</td>
          <td className="p-3">—</td>
          {rows.map(({ q, c }) => <td key={q.quoteId} className="p-3 font-semibold">{money(c?.premium)}</td>)}
        </tr>
        <tr className="border-t border-slate-100">
          <td className="p-3">التكلفة للعضو</td>
          <td className="p-3">—</td>
          {rows.map(({ q, c }) => (
            <td key={q.quoteId} className="p-3 font-bold text-ink">{c && c.coveredMembers > 0 ? money(c.premium / c.coveredMembers) : "—"}</td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function Section({ title, span }: { title: string; span: number }) {
  return (
    <tr>
      <td colSpan={span} className="bg-mint px-3 py-2 text-xs font-bold text-ink">{title}</td>
    </tr>
  );
}
