"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, FileCheck2, FileUp, History, Lock, Send, ShieldCheck } from "lucide-react";
import { api, ApiError, post, upload } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, lastYearToB, money, roomLabels } from "@/lib/format";
import type { Benefits, ClaimsSummary, Quote, Rfq, RfqClass } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { AiTag, Alert, Badge, Button, Card, Field, Input, SectionTitle, Spinner, cx } from "@/components/ui";

const CATS = [
  { count: "employees", rate: "rateEmployee", label: "موظف" },
  { count: "spouses", rate: "rateSpouse", label: "زوج/زوجة" },
  { count: "children", rate: "rateChild", label: "أطفال" },
  { count: "seniors", rate: "rateSenior", label: "أب/أم" },
] as const;

type RateKey = (typeof CATS)[number]["rate"];
interface ClassBase {
  rfqClassId: number;
  insurerClassName: string | null;
  networkName: string | null;
  benefits: Benefits;
  hospitalIds: number[];
  rates: Partial<Record<RateKey, number | null>>;
}
type Extracted = { fallback?: boolean; classes?: (Partial<ClassBase> & { rfqClassId?: number; hospitalNames?: string[]; rateEmployee?: number; rateSpouse?: number; rateChild?: number; rateSenior?: number })[]; exclusions?: string };

const BENEFIT_ROWS: { label: string; v: (b: Benefits) => string }[] = [
  { label: "الحد السنوي", v: (b) => money(b.annualLimit) },
  { label: "الغرفة", v: (b) => roomLabels[b.roomType ?? "SHARED"] },
  { label: "الولادة", v: (b) => money(b.maternityLimit) },
  { label: "الأسنان", v: (b) => money(b.dentalLimit) },
  { label: "النظارات", v: (b) => money(b.opticalLimit) },
  { label: "نسبة التحمل", v: (b) => (b.opCopayPercent ? `${b.opCopayPercent}%` : "Nil") },
  { label: "سقف التحمل", v: (b) => (b.opCopayPercent ? `${b.opCopayCap ?? "—"} ريال` : "0") },
];

/** Insurer portal for one request: review, then (optionally) price it with the offer PDF and a total. */
export default function PriceRfq() {
  const { id } = useParams<{ id: string }>();
  const { ready } = useRequireRole(["INSURER"]);
  const router = useRouter();
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [existing, setExisting] = useState<Quote | null>(null);
  const [claims, setClaims] = useState<ClaimsSummary | null>(null);
  const [pdf, setPdf] = useState<{ name: string; extracted: Extracted } | null>(null);
  const [total, setTotal] = useState("");
  const [validity, setValidity] = useState(30);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    Promise.all([
      api<Rfq>(`/insurer/rfqs/${id}`),
      api<Quote>(`/insurer/rfqs/${id}/quote`).catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
    ])
      .then(([r, q]) => {
        setRfq(r);
        setExisting(q);
        if (q) {
          setTotal(String(Math.round(q.totalPremium)));
          setValidity(q.validityDays ?? 30);
          setNotes(q.notes ?? "");
        }
        if (r.pricingStarted) api<ClaimsSummary>(`/insurer/rfqs/${id}/claims`).then(setClaims).catch(() => {});
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  if (!rfq) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;
  const started = !!rfq.pricingStarted;
  const open = rfq.status === "OPEN";
  const totalNum = Number(total.replace(/,/g, "")) || 0;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await post<Rfq>(`/insurer/rfqs/${id}/start-pricing`);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onPdf(file: File) {
    setBusy(true);
    setError(null);
    try {
      setPdf({ name: file.name, extracted: await upload<Extracted>("/insurer/extract", file) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  /** Per-class data comes from the offer document (or the previous offer, or the request); rates are scaled to the typed total. */
  function buildClasses(r: Rfq) {
    const ex = pdf?.extracted.fallback ? undefined : pdf?.extracted.classes;
    const bases: ClassBase[] = r.classes.map((c, i) => {
      const e = ex?.find((x) => x.rfqClassId === c.id) ?? ex?.[i];
      const prev = existing?.classes.find((x) => x.rfqClassId === c.id);
      if (e) {
        return { rfqClassId: c.id, insurerClassName: e.insurerClassName ?? null, networkName: e.networkName ?? null,
          benefits: { ...c.benefits, ...(e.benefits ?? {}) }, hospitalIds: c.hospitals.map((h) => h.id),
          rates: { rateEmployee: e.rateEmployee, rateSpouse: e.rateSpouse, rateChild: e.rateChild, rateSenior: e.rateSenior } };
      }
      if (prev) {
        return { rfqClassId: c.id, insurerClassName: prev.insurerClassName, networkName: prev.networkName, benefits: prev.benefits,
          hospitalIds: prev.hospitals.map((h) => h.id),
          rates: { rateEmployee: prev.rateEmployee, rateSpouse: prev.rateSpouse, rateChild: prev.rateChild, rateSenior: prev.rateSenior } };
      }
      return { rfqClassId: c.id, insurerClassName: null, networkName: null, benefits: c.benefits, hospitalIds: c.hospitals.map((h) => h.id), rates: {} };
    });
    const premiumOf = (b: ClassBase, c: RfqClass) => CATS.reduce((s, k) => s + (b.rates[k.rate] ?? 0) * c[k.count], 0);
    const basePremium = bases.reduce((s, b, i) => s + premiumOf(b, r.classes[i]), 0);
    const uniform = totalNum / Math.max(r.totalMembers, 1);
    return bases.map((b, i) => {
      const c = r.classes[i];
      const rate = (k: (typeof CATS)[number]) => {
        if (c[k.count] === 0) return null;
        const v = basePremium > 0 && b.rates[k.rate] ? (b.rates[k.rate] as number) * (totalNum / basePremium) : uniform;
        return Math.round(v * 100) / 100;
      };
      return { rfqClassId: b.rfqClassId, insurerClassName: b.insurerClassName, networkName: b.networkName, benefits: b.benefits, hospitalIds: b.hospitalIds,
        rateEmployee: rate(CATS[0]), rateSpouse: rate(CATS[1]), rateChild: rate(CATS[2]), rateSenior: rate(CATS[3]) };
    });
  }

  async function submit() {
    if (!rfq) return;
    setBusy(true);
    setError(null);
    try {
      await post<Quote>(`/insurer/rfqs/${id}/quote`, {
        validityDays: validity, exclusions: null, notes, offerFileName: pdf?.name ?? existing?.offerFileName ?? null, classes: buildClasses(rfq),
      });
      router.push("/insurer/quotes");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const hasFile = !!pdf || !!existing?.offerFileName || !!existing;
  const canSubmit = open && hasFile && totalNum > 0 && !busy;

  return (
    <Shell ready={ready} badge={<span className="rounded-full bg-mint px-3 py-1.5 text-[13px] font-semibold text-brand-dark">نسخة الطلب {rfq.revision}</span>}>
      <PageHeader
        eyebrow={<span dir="ltr">{rfq.reference}</span>}
        title={rfq.companyName}
        sub={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={rfq.status} />{rfq.city} · {rfq.totalMembers} عضو · بداية الوثيقة {date(rfq.policyStart)} · آخر موعد {date(rfq.deadline)}{started && !existing && <Badge tone="blue">جاري التسعير</Badge>}{existing && <Badge tone="green">أرسلتم عرض</Badge>}</span>}
      />

      {existing?.stale && (
        <div className="flex items-start gap-3 rounded-xl border border-note-line bg-ask-bg px-5 py-4 text-note-text">
          <AlertTriangle size={22} className="mt-0.5 shrink-0 text-note-strong" />
          <div className="leading-7">
            <strong>العميل حدّث طلبه إلى نسخة {existing.currentRevision}.</strong> عرضكم مبني على نسخة {existing.rfqRevision}
            {existing.membersAtSubmit > 0 && <> ({existing.membersAtSubmit} عضو)</>}، والطلب الآن {existing.currentMembers} عضو. حدّثوا السعر وأعيدوا الإرسال.
          </div>
        </div>
      )}
      {existing?.negotiationRequested && (
        <div className="flex items-start gap-3 rounded-xl border border-[#A9BEF5] bg-[#F5F8FF] px-5 py-4 text-up">
          <span className="rounded-md bg-ai px-2 py-0.5 text-xs font-bold text-white">طلب مفاوضة</span>
          <div className="leading-7"><strong>العميل طلب مفاوضة على عرضكم:</strong> {existing.negotiationNote} · حدّثوا العرض وأعيدوا الإرسال للرد.</div>
        </div>
      )}
      {error && <Alert>{error}</Alert>}

      {/* Requested benefits per class: always visible */}
      <Card>
        <SectionTitle aside={<span className="text-[13px] text-muted">اسم العميل مخفي، والتواصل عبر قارن فقط</span>}>المنافع المطلوبة لكل فئة</SectionTitle>
        <BenefitTable classes={rfq.classes} benefitsOf={(c) => c.benefits} extraRow={{ label: "الأعضاء", v: (c) => String(c.totalMembers) }}
          hospitalsRow={(c) => (c.hospitals.length ? c.hospitals.map((h) => h.nameAr).join("، ") : "بدون تفضيل")} />
      </Card>

      {!started ? (
        <Card className="flex flex-col items-center gap-3 border-brand py-10 text-center">
          <Lock size={32} className="text-brand" />
          <div className="text-xl font-bold">تبون تسعّرون هذا الطلب؟</div>
          <div className="max-w-xl leading-7 text-muted">
            التسعير اختياري. لما تبدأون تظهر لكم بيانات الموظفين لكل فئة، وجدول منافع السنة الماضية، وتقرير المطالبات السابقة، ويشوف العميل إنكم تسعّرون طلبه.
          </div>
          {open ? <Button disabled={busy} onClick={start} className="px-6 py-3">سعّر الطلب الآن</Button> : <Badge>الطلب مغلق</Badge>}
        </Card>
      ) : (
        <>
          {/* Census */}
          <Card>
            <SectionTitle aside={<span className="text-[13px] text-muted">بدون أسماء</span>}>بيانات الموظفين</SectionTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[15px]">
                <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">الفئة</th>{CATS.map((k) => <th key={k.count} className="px-3 py-2">{k.label}</th>)}<th className="px-3 py-2">الإجمالي</th></tr></thead>
                <tbody className="text-center">
                  {rfq.classes.map((c) => (
                    <tr key={c.id} className="border-b border-divider">
                      <td className="px-3 py-2 text-right font-semibold">{c.name}</td>
                      {CATS.map((k) => <td key={k.count}>{c[k.count]}</td>)}
                      <td className="font-bold">{c.totalMembers}</td>
                    </tr>
                  ))}
                  <tr className="bg-canvas font-bold"><td className="px-3 py-2 text-right">المجموع</td>{CATS.map((k) => <td key={k.count}>{rfq.classes.reduce((s, c) => s + c[k.count], 0)}</td>)}<td>{rfq.totalMembers}</td></tr>
                </tbody>
              </table>
            </div>
            {rfq.censusReview && (
              <div className="mt-4 rounded-xl border border-note-line bg-ask-bg px-4 py-3 text-[14px] leading-7 text-note-text">
                <div className="flex items-center gap-2 font-bold"><AlertTriangle size={16} className="text-note-strong" /> ملاحظات على ملف الموظفين كمّل عليها العميل</div>
                <div className="whitespace-pre-line">{rfq.censusReview}</div>
              </div>
            )}
          </Card>

          {/* Claims experience */}
          <Card>
            <SectionTitle aside={<AiTag label="مستخرج من تقرير المطالبات" />}>المطالبات السابقة</SectionTitle>
            {claims ? (
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <Mini label="فترة التقرير" value={`${claims.months} شهر`} sub={`${date(claims.from)} – ${date(claims.to)}`} />
                  <Mini label="نسبة الخسارة (آخر سنة)" value={`${claims.lossRatioPercent}%`} strong />
                  <Mini label="المطالبات المدفوعة" value={money(claims.claimsPaid)} sub="ريال" />
                  <Mini label="القسط" value={money(claims.premium)} sub="ريال" />
                </div>
                <table className="w-full text-sm">
                  <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">السنة</th><th>القسط</th><th>المطالبات</th><th>نسبة الخسارة</th></tr></thead>
                  <tbody className="text-center">
                    {claims.years.map((y) => (
                      <tr key={y.label} className="border-b border-divider"><td className="px-3 py-2 text-right">{y.label}</td><td>{money(y.premium)}</td><td>{money(y.claimsPaid)}</td><td className="font-semibold">{y.lossRatioPercent}%</td></tr>
                    ))}
                  </tbody>
                </table>
                {rfq.claimsFileName && <div className="text-[13px] text-muted">الملف: <span dir="ltr">{rfq.claimsFileName}</span></div>}
              </div>
            ) : <div className="text-muted">جاري التحميل…</div>}
          </Card>

          {/* Last year's table of benefits */}
          <Card>
            <SectionTitle aside={<span className="flex items-center gap-1 text-[13px] text-muted"><History size={14} /> الوثيقة الحالية</span>}>جدول منافع السنة الماضية (ToB)</SectionTitle>
            <BenefitTable classes={rfq.classes} benefitsOf={(c) => lastYearToB(c.name)} />
          </Card>

          {/* Pricing */}
          <Card className="flex flex-col gap-5 border-brand">
            <SectionTitle>{existing ? "تحديث عرضكم" : "إرسال العرض"}</SectionTitle>
            <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && onPdf(e.target.files[0])} />
            <div className={cx("flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed p-5", hasFile ? "border-mint-line bg-mint-soft" : "border-line-strong bg-canvas")}>
              <div className="flex items-center gap-3">
                {hasFile ? <FileCheck2 size={28} className="text-brand" /> : <FileUp size={28} className="text-brand" />}
                <div>
                  <div className="font-semibold">{pdf ? <span dir="ltr">{pdf.name}</span> : existing?.offerFileName ? <span dir="ltr">{existing.offerFileName}</span> : existing ? "عرضكم المرسل سابقًا" : "ارفعوا ملف عرضكم (PDF) *"}</div>
                  <div className="text-[13px] text-muted">الفئات والشبكات والمنافع تُستخرج من الملف تلقائيًا وتُقارن بطلب العميل.</div>
                </div>
              </div>
              <Button variant="outline" disabled={busy || !open} onClick={() => fileRef.current?.click()}>{hasFile ? "استبدال الملف" : "رفع ملف العرض"}</Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="إجمالي السعر السنوي (ريال، بدون ضريبة) *" hint={totalNum ? `شامل الضريبة 15%: ${money(Math.round(totalNum * 1.15))} · ${money(Math.round(totalNum / rfq.totalMembers))} للعضو` : "اكتبوا الإجمالي كما في عرضكم"}>
                <Input dir="ltr" inputMode="numeric" value={total} disabled={!open} onChange={(e) => setTotal(e.target.value.replace(/[^\d.,]/g, ""))} />
              </Field>
              <Field label="صلاحية العرض (يوم)"><Input type="number" min={1} dir="ltr" value={validity} disabled={!open} onChange={(e) => setValidity(Number(e.target.value))} /></Field>
              <Field label="ملاحظات للعميل"><Input value={notes} disabled={!open} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[13px] text-muted"><ShieldCheck size={15} /> العرض يُسجَّل على نسخة الطلب {rfq.revision} ({rfq.totalMembers} عضو)</span>
              <Button disabled={!canSubmit} onClick={submit} className="px-5 py-3"><Send size={16} /> {existing ? "تحديث العرض" : "إرسال العرض"}</Button>
            </div>
          </Card>
        </>
      )}
    </Shell>
  );
}

function BenefitTable({ classes, benefitsOf, extraRow, hospitalsRow }: {
  classes: RfqClass[]; benefitsOf: (c: RfqClass) => Benefits; extraRow?: { label: string; v: (c: RfqClass) => string }; hospitalsRow?: (c: RfqClass) => string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-[15px]">
        <thead><tr className="bg-canvas text-ink-soft"><th className="w-44 px-3 py-2 text-right">المنفعة</th>{classes.map((c) => <th key={c.id} className="px-3 py-2 text-right">{c.name}</th>)}</tr></thead>
        <tbody>
          {extraRow && <tr className="border-b border-divider"><td className="px-3 py-2 text-muted">{extraRow.label}</td>{classes.map((c) => <td key={c.id} className="px-3 py-2 font-semibold">{extraRow.v(c)}</td>)}</tr>}
          {BENEFIT_ROWS.map((row) => (
            <tr key={row.label} className="border-b border-divider">
              <td className="px-3 py-2 text-muted">{row.label}</td>
              {classes.map((c) => <td key={c.id} className="px-3 py-2">{row.v(benefitsOf(c))}</td>)}
            </tr>
          ))}
          {hospitalsRow && <tr><td className="px-3 py-2 text-muted">مستشفيات مفضّلة</td>{classes.map((c) => <td key={c.id} className="px-3 py-2 text-sm">{hospitalsRow(c)}</td>)}</tr>}
        </tbody>
      </table>
    </div>
  );
}

function Mini({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={cx("rounded-lg px-4 py-3", strong ? "bg-brand text-white" : "bg-canvas")}>
      <div className={cx("text-[13px]", strong ? "text-white/80" : "text-muted")}>{label}</div>
      <div className="text-xl font-bold">{value}</div>
      {sub && <div className={cx("text-[12px]", strong ? "text-white/70" : "text-muted")}>{sub}</div>}
    </div>
  );
}
