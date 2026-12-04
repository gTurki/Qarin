"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, HelpCircle, Sparkles, XCircle } from "lucide-react";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Badge, Card, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { money } from "@/lib/format";
import type { RealCell, RealOffer, RealOverview, RealRequest } from "@/lib/types";

const CAT_AR: Record<string, string> = { employee: "الموظف", spouse: "الزوج/ة", child: "الأبناء", child_over_18: "الأبناء +18", senior: "كبار السن", other: "أخرى" };

export default function RealOffersPage() {
  const { ready } = useRequireRole(["CLIENT", "BROKER"]);
  const [data, setData] = useState<RealOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!ready) return;
    api<RealOverview>("/client/real-offers").then(setData).catch((e) => setError(e.message));
  }, [ready]);

  if (!data) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;
  const req = data.requests[active];

  return (
    <Shell ready={ready}>
      <PageHeader
        title="عروض حقيقية مستخرجة بالذكاء الاصطناعي"
        sub={<span className="flex items-center gap-2"><Sparkles size={14} className="text-amber" /> {data.sourceAr}</span>}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {data.requests.map((r, i) => (
          <button key={r.id} onClick={() => setActive(i)}
            className={cx("rounded-xl px-4 py-2 text-sm font-semibold", i === active ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-slate-200")}>
            {r.companyName} · {r.members} عضو · {r.offers.length} عروض
          </button>
        ))}
      </div>
      {req && <RequestView key={req.id} req={req} />}
    </Shell>
  );
}

function RequestView({ req }: { req: RealRequest }) {
  const [cls, setCls] = useState(0);
  const cheapest = req.offers.find((o) => o.cheapest);
  const trap = cheapest && !cheapest.recommended && cheapest.redCount > 0;
  const matrix = req.classes[cls];

  return (
    <>
      <div className={cx("mb-6 flex items-start gap-3 rounded-2xl p-5", trap ? "border-2 border-red-300 bg-red-50 text-red-900" : "bg-mint text-ink")}>
        {trap ? <AlertTriangle className="mt-0.5 shrink-0 text-red-600" /> : <CheckCircle2 className="mt-0.5 shrink-0 text-brand" />}
        <div className="text-base font-semibold leading-relaxed">{req.headlineAr}</div>
      </div>

      <div className="mb-8 grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(req.offers.length, 4)}, minmax(0, 1fr))` }}>
        {req.offers.map((o) => <OfferCard key={o.id} o={o} />)}
      </div>

      <Card className="mb-6 overflow-x-auto p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4">
          <h2 className="ml-4 font-bold text-ink">المقارنة التفصيلية</h2>
          {req.classes.map((c, i) => (
            <button key={c.key} onClick={() => setCls(i)}
              className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", i === cls ? "bg-ink text-white" : "bg-slate-100 text-ink")}>
              {c.label} <span className="text-xs opacity-70">({c.members})</span>
            </button>
          ))}
        </div>
        {matrix && (
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="bg-slate-50 text-right">
                <th className="w-48 p-3 font-semibold text-slate-600">البند</th>
                <th className="p-3 font-semibold text-ink">المطلوب</th>
                {req.offers.map((o) => {
                  const c = o.classes.find((x) => x.key === matrix.key);
                  return (
                    <th key={o.id} className="p-3">
                      <div className="font-bold text-ink">{o.insurerShort}</div>
                      <div className="text-xs font-normal text-slate-500">
                        فئتهم: <span dir="ltr">{c?.rawName ?? "—"}</span> · الشبكة: <span dir="ltr">{c?.network ?? "—"}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-100 bg-slate-50/50">
                <td className="p-3 text-slate-600">أعداد الأعضاء</td>
                <td className="p-3 text-xs text-slate-600" colSpan={req.offers.length + 1}>
                  {Object.entries(matrix.census).filter(([, n]) => n > 0).map(([k, n]) => `${CAT_AR[k] ?? k}: ${n}`).join(" · ")}
                </td>
              </tr>
              {matrix.rows.map((r) => {
                const first = Object.values(r.byOffer)[0];
                return (
                  <tr key={r.label} className="border-t border-slate-100">
                    <td className="p-3 font-medium text-ink">{r.label}</td>
                    <td className="p-3 font-semibold">{first?.required ?? "—"}</td>
                    {req.offers.map((o) => <CellView key={o.id} c={r.byOffer[o.id]} />)}
                  </tr>
                );
              })}
              <tr className="border-t-2 border-slate-200">
                <td className="p-3 font-medium text-ink">السعر للفرد (ريال)</td>
                <td className="p-3 text-xs text-slate-500">قبل الضريبة</td>
                {req.offers.map((o) => {
                  const c = o.classes.find((x) => x.key === matrix.key);
                  const entries = Object.entries(c?.rates ?? {}).filter(([, v]) => v != null);
                  return (
                    <td key={o.id} className="p-3 text-xs leading-6 text-slate-700">
                      {entries.length === 0 ? "—" : entries.map(([k, v]) => <div key={k}>{CAT_AR[k] ?? k}: <b>{money(v)}</b></div>)}
                      {c?.classTotal != null && <div className="mt-1 text-slate-500">إجمالي الفئة: {money(c.classTotal)}</div>}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        )}
        <div className="flex flex-wrap gap-4 border-t border-slate-100 p-3 text-xs text-slate-500">
          <span className="flex items-center gap-1"><FileText size={12} /> مرّر على أي خلية لرؤية الصفحة والنص الأصلي من ملف العرض</span>
          <span className="flex items-center gap-1"><HelpCircle size={12} className="text-amber" /> غير مذكور = يحتاج تأكيد، مو «غير مغطى»</span>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {req.offers.map((o) => <OfferNotes key={o.id} o={o} />)}
      </div>
    </>
  );
}

function CellView({ c }: { c?: RealCell }) {
  if (!c) return <td className="p-3 text-slate-400">—</td>;
  const tone = {
    MATCH: "", BETTER: "text-emerald-700", NA: "text-slate-500",
    WORSE: "bg-red-100 font-semibold text-red-800", MISSING: "bg-red-100 font-semibold text-red-800",
    UNKNOWN: "bg-amber-50 text-amber-900",
  }[c.status];
  const icon = c.status === "MATCH" || c.status === "BETTER"
    ? <CheckCircle2 size={14} className="shrink-0 text-brand" />
    : c.status === "WORSE" || c.status === "MISSING" ? <XCircle size={14} className="shrink-0 text-red-600" />
    : c.status === "UNKNOWN" ? <HelpCircle size={14} className="shrink-0 text-amber" /> : null;
  const title = c.source ? `صفحة ${c.source.page ?? "؟"}${c.source.text ? `: ${c.source.text}` : ""}` : undefined;
  return (
    <td className={cx("p-3", tone)} title={title}>
      <span className="flex items-center gap-1.5">{icon}{c.offered}{c.status === "BETTER" && <span className="text-xs">(أفضل)</span>}</span>
      {c.source?.page != null && <span className="text-[10px] text-slate-400">ص {c.source.page}</span>}
    </td>
  );
}

function OfferCard({ o }: { o: RealOffer }) {
  return (
    <div className={cx("flex flex-col rounded-2xl border-2 bg-white p-5",
      o.recommended ? "border-brand" : o.redCount > 0 ? "border-red-300" : "border-slate-200")}>
      <div className="mb-3 flex flex-wrap gap-1">
        {o.recommended && <Badge tone="green">الموصى به</Badge>}
        {o.cheapest && <Badge tone="amber">الأرخص للعضو</Badge>}
        {o.status === "indicative" && <Badge tone="slate">عرض مبدئي</Badge>}
        {o.census.stale && <Badge tone="red">بيانات أعضاء قديمة</Badge>}
      </div>
      <div className="text-lg font-bold text-ink">{o.insurerShort}</div>
      <div className="truncate text-xs text-slate-500" title={o.insurer}>{o.insurer}</div>
      <div className="mt-4 text-3xl font-bold text-ink">{money(o.perMember == null ? null : Math.round(o.perMember))}</div>
      <div className="text-xs text-slate-500">ريال للعضو (قبل الضريبة)</div>
      <dl className="mt-4 space-y-1.5 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500">الإجمالي شامل الضريبة</dt><dd className="font-semibold">{money(o.totalInclVat == null ? null : Math.round(o.totalInclVat))}</dd></div>
        <div className="flex justify-between">
          <dt className="text-slate-500">الأعضاء في العرض</dt>
          <dd className={cx("font-semibold", o.census.stale && "text-red-600")}>{o.census.offerMembers ?? "؟"} / {o.census.requestMembers}</dd>
        </div>
        <div className="flex justify-between"><dt className="text-slate-500">نسبة المطابقة</dt><dd className="font-semibold">{o.compliance}%</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">رقم العرض</dt><dd dir="ltr" className="text-xs">{o.quoteRef ?? "—"}</dd></div>
      </dl>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={cx("h-full", o.compliance === 100 ? "bg-brand" : o.compliance >= 90 ? "bg-amber" : "bg-danger")} style={{ width: `${o.compliance}%` }} />
      </div>
      <div className="mt-3 flex gap-2 text-xs">
        {o.redCount > 0 ? <Badge tone="red"><XCircle size={12} /> {o.redCount} نقص جوهري</Badge> : <Badge tone="green"><CheckCircle2 size={12} /> بدون نواقص جوهرية</Badge>}
        {o.orangeCount > 0 && <Badge tone="amber">{o.orangeCount} يحتاج تأكيد</Badge>}
      </div>
    </div>
  );
}

function OfferNotes({ o }: { o: RealOffer }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <span className="font-bold text-ink">{o.insurerShort}</span>
        <span className="text-xs text-slate-500">{o.flags.length} ملاحظة</span>
      </div>
      <ul className="space-y-2 text-sm">
        {o.flags.length === 0 && <li className="text-emerald-700">مطابق للطلب في البنود المقارنة</li>}
        {o.flags.map((f, i) => (
          <li key={i} className={cx("flex gap-2 rounded-lg px-2 py-1.5", f.severity === "RED" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900")}>
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{f.className && <b>{f.className}: </b>}{f.messageAr}</span>
          </li>
        ))}
      </ul>
      {o.warnings.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <button className="flex items-center gap-1 text-xs font-semibold text-ink" onClick={() => setOpen(!open)}>
            <Sparkles size={12} className="text-amber" /> ملاحظات النموذج أثناء الاستخراج ({o.warnings.length}) {open ? "▲" : "▼"}
          </button>
          {open && <ul className="mt-2 list-disc space-y-1 pr-4 text-xs leading-5 text-slate-600">{o.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </div>
      )}
    </Card>
  );
}
