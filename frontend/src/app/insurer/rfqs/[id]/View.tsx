"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight, Download, FileCheck2, FileUp, Lock } from "lucide-react";
import { api, ApiError, download, post, upload } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, lastYearToB, money, roomLabels } from "@/lib/format";
import { STAGES, chip, pricingStage, quoteStage, sizeOf, leftShort, timeLeft, useInsurerCounts, type Stage, useNow } from "@/lib/insurer";
import type { Benefits, ClaimsSummary, Quote, Rfq, RfqClass } from "@/lib/types";
import { Shell } from "@/components/Shell";
import { AiTag, Alert, Button, Field, Input, Spinner, cx } from "@/components/ui";

const CATS = [
  { count: "employees", rate: "rateEmployee", label: "موظف" },
  { count: "spouses", rate: "rateSpouse", label: "زوج / زوجة" },
  { count: "children", rate: "rateChild", label: "ابن / ابنة" },
  { count: "seniors", rate: "rateSenior", label: "والدان" },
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
type Extracted = { fallback?: boolean; classes?: (Partial<ClassBase> & { rfqClassId?: number; rateEmployee?: number; rateSpouse?: number; rateChild?: number; rateSenior?: number })[] };

const BENEFIT_ROWS: { label: string; v: (b: Benefits) => string }[] = [
  { label: "الحد السنوي (ر.س)", v: (b) => money(b.annualLimit) },
  { label: "نوع الغرفة", v: (b) => roomLabels[b.roomType ?? "SHARED"] },
  { label: "نسبة التحمل", v: (b) => (b.opCopayPercent ? `${b.opCopayPercent}%` : "0%") },
  { label: "سقف التحمل للزيارة", v: (b) => (b.opCopayPercent ? `${b.opCopayCap ?? "—"} ر.س` : "بدون") },
  { label: "الولادة (ر.س)", v: (b) => money(b.maternityLimit) },
  { label: "الأسنان (ر.س)", v: (b) => money(b.dentalLimit) },
  { label: "النظارات (ر.س)", v: (b) => money(b.opticalLimit) },
];

const BANNERS: Partial<Record<Stage, { tone: string; title: string; text: (left: string) => string }>> = {
  pricing: { tone: "bg-ask-bg text-ask", title: "أنتم ملتزمون بتسعير هذا الطلب", text: (l) => `ارفعوا عرض السعر قبل انتهاء المهلة. المتبقي: ${l}` },
  revision: { tone: "bg-down-bg text-down", title: "العرض يحتاج تحديث", text: () => "حدّث العميل طلبه أو طلب التفاوض. يُرجى تحديث العرض وإعادة رفعه." },
  submitted: { tone: "bg-up-bg text-up", title: "عرضكم مرفوع وبانتظار قرار العميل", text: () => "سيتم إشعاركم فور اتخاذ العميل قراره." },
  won: { tone: "bg-ok-bg text-ok", title: "اختار العميل عرضكم", text: () => "أصبحت بيانات العميل متاحة لكم لإتمام التعاقد." },
  partial: { tone: "bg-ok-bg text-ok", title: "اختار العميل عرضكم لبعض الفئات", text: () => "أصبحت بيانات العميل متاحة لكم لإتمام التعاقد على الفئات المختارة." },
  lost: { tone: "bg-gray-bg text-gray", title: "اختار العميل عرضًا آخر", text: () => "لا تظهر لكم تفاصيل العروض الأخرى. نشكركم على المشاركة." },
  expired: { tone: "bg-gray-bg text-gray", title: "انتهت مهلة رفع العرض", text: () => "لم يُرفع عرض خلال المهلة، وأُغلق الطلب بالنسبة لكم." },
};

/** Insurer view of one request: summary first, then (after committing to price) the files and the offer upload. */
export default function InsurerRequest() {
  const { id } = useParams<{ id: string }>();
  const { ready } = useRequireRole(["INSURER"]);
  const counts = useInsurerCounts(ready);
  const router = useRouter();
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [claims, setClaims] = useState<ClaimsSummary | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pdf, setPdf] = useState<{ name: string; extracted: Extracted } | null>(null);
  const [total, setTotal] = useState("");
  const [validity, setValidity] = useState(30);
  const [notes, setNotes] = useState("");
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    Promise.all([
      api<Rfq>(`/insurer/rfqs/${id}`),
      api<Quote>(`/insurer/rfqs/${id}/quote`).catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
    ])
      .then(([r, q]) => {
        setRfq(r);
        setQuote(q);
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

  if (!rfq) return <Shell ready={ready} counts={counts}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;

  const open = rfq.status === "OPEN";
  const started = !!rfq.pricingStarted;
  const stage: Stage = quote ? quoteStage(quote) : started ? pricingStage(rfq, now) : "open";
  const st = STAGES[stage];
  const banner = BANNERS[stage];
  const left = timeLeft(rfq.pricingDueOn, now, "تنتهي المهلة");
  const canUpload = open && (stage === "pricing" || stage === "revision" || (stage === "submitted" && editing));
  const totalNum = Number(total.replace(/,/g, "")) || 0;
  const tot = CATS.map((k) => rfq.classes.reduce((s, c) => s + c[k.count], 0));

  async function commit() {
    setBusy(true);
    setError(null);
    try {
      await post<Rfq>(`/insurer/rfqs/${id}/start-pricing`);
      setConfirm(false);
      setToast("تم الالتزام بالتسعير. أصبحت ملفات الطلب متاحة، ولديكم مهلة 7 أيام لرفع العرض.");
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

  /** Per-class details come from the offer document (or the previous offer, or the request); rates are scaled to the typed total. */
  function buildClasses(r: Rfq) {
    const ex = pdf?.extracted.fallback ? undefined : pdf?.extracted.classes;
    const bases: ClassBase[] = r.classes.map((c, i) => {
      const e = ex?.find((x) => x.rfqClassId === c.id) ?? ex?.[i];
      const prev = quote?.classes.find((x) => x.rfqClassId === c.id);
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
        validityDays: validity, exclusions: null, notes, offerFileName: pdf?.name ?? quote?.offerFileName ?? null, classes: buildClasses(rfq),
      });
      setPdf(null);
      setEditing(false);
      setToast(quote ? "تم تحديث عرضكم، وهو بانتظار قرار العميل." : "تم رفع عرضكم، وهو الآن بانتظار قرار العميل.");
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Automatic checks on the offer before it reaches the client (the design's file check).
  const hasFile = !!pdf || !!quote?.offerFileName;
  const validUntil = new Date(now + validity * 86400000);
  const checks: { ok: boolean; text: string }[] = [
    { ok: hasFile, text: hasFile ? `ملف العرض مرفق: ${pdf?.name ?? quote?.offerFileName}` : "ملف العرض (PDF) غير مرفق" },
    { ok: totalNum > 0, text: totalNum > 0 ? `الإجمالي السنوي ${money(totalNum)} ر.س · ${money(Math.round(totalNum / Math.max(rfq.totalMembers, 1)))} للعضو` : "يُرجى إدخال إجمالي السعر السنوي" },
    { ok: true, text: `العرض يُسجَّل على نسخة الطلب ${rfq.revision} (${rfq.totalMembers} عضو)` },
    { ok: !rfq.policyStart || validUntil >= new Date(now), text: `العرض صالح حتى ${date(validUntil.toISOString().slice(0, 10))}` },
  ];
  if (pdf?.extracted.fallback) checks.push({ ok: true, text: "قراءة الملف بالذكاء الاصطناعي غير متاحة الآن: سُجّل العرض على المنافع المطلوبة، والإجمالي موزّع على الأعضاء." });
  if (notes && notes !== notes.replace(/[\w.+-]+@[\w-]+\.[\w.]+|(?:\+?966|0)?\s*5\d(?:[\s-]?\d){7}/g, "")) {
    checks.push({ ok: true, text: "تتضمن ملاحظات العرض بيانات تواصل، وستُحجب قبل عرضها على العميل." });
  }
  const failed = checks.filter((c) => !c.ok).length;

  return (
    <Shell ready={ready} counts={counts}>
      {toast && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-ok-bg px-[18px] py-3 font-medium text-ok">
          <span>{toast}</span>
          <button className="min-h-11 px-1 text-sm font-semibold" onClick={() => setToast(null)}>إغلاق</button>
        </div>
      )}

      <div><button className="flex min-h-11 items-center gap-1 text-sm font-semibold text-brand" onClick={() => router.push(stage === "open" ? "/insurer" : "/insurer/quotes")}><ArrowRight size={16} /> العودة</button></div>

      <div className="flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 text-[28px] font-bold" dir="ltr">{rfq.reference}</h1>
          <span className={cx("rounded-full px-[11px] py-[3px] text-[13px] font-semibold", chip[st.tone])}>{st.label}</span>
          <Chip tone={rfq.renewal ? "blue" : "gray"}>{rfq.renewal ? "تجديد" : "جديد"}</Chip>
          <span className="rounded-full bg-mint px-[11px] py-[3px] text-[13px] font-semibold text-brand-dark">نسخة الطلب {rfq.revision}</span>
        </div>
        <span className="text-muted">{rfq.sector ?? "—"} · {rfq.city} · شركة {sizeOf(rfq.totalMembers)}</span>
      </div>

      {banner && (
        <div className={cx("flex flex-col gap-0.5 rounded-xl px-[18px] py-3.5", banner.tone)}>
          <span className="font-bold">{banner.title}</span>
          <span className="text-sm">{stage === "revision" && quote?.negotiationRequested ? `طلب مفاوضة من العميل: ${quote.negotiationNote}` : banner.text(left)}</span>
        </div>
      )}

      {rfq.revealedClient && (
        <Box className="flex flex-col gap-3 border-[#9BD2AE]">
          <span className="font-bold">بيانات العميل (أُتيحت بعد اختيار عرضكم)</span>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
            <Kv k="اسم الشركة" v={rfq.revealedClient.name} />
            <Kv k="السجل التجاري" v={rfq.revealedClient.crNumber ?? "—"} />
            <Kv k="مسؤول التواصل" v={rfq.revealedClient.contactName ?? "—"} />
            <Kv k="الإيميل" v={rfq.revealedClient.contactEmail ?? "—"} ltr />
          </div>
        </Box>
      )}

      {error && <Alert>{error}</Alert>}

      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
        <Stat label="عدد الموظفين" value={rfq.totalEmployees.toLocaleString("en-US")} />
        <Stat label="إجمالي المؤمّن عليهم (مع التابعين)" value={rfq.totalMembers.toLocaleString("en-US")} />
        <Stat label="عدد الفئات" value={rfq.classes.length} />
        <Stat label="تجربة المطالبات المرفقة" value={rfq.claimsMonths ? `${rfq.claimsMonths} شهرًا` : "لا يوجد (تأمين جديد)"} />
        <Stat label="آخر موعد لتقديم العروض" value={date(rfq.deadline)} sub={leftShort(rfq.deadline, now)} />
        {started && rfq.pricingDueOn && <Stat label="مهلة رفع عرضكم" value={date(rfq.pricingDueOn)} sub={leftShort(rfq.pricingDueOn, now)} />}
        <Stat label="تاريخ بدء الوثيقة" value={date(rfq.policyStart)} />
      </div>

      {/* Census per class and relation: only after committing */}
      <Box id="census" className="scroll-mt-6 overflow-hidden !p-0">
        <div className="flex items-center justify-between gap-2 px-5 py-4 font-bold">
          توزيع المؤمّن عليهم حسب الفئة والعلاقة
          {!started && <span className="flex items-center gap-1 rounded-full bg-gray-bg px-[11px] py-[3px] text-[13px] font-semibold text-gray"><Lock size={13} /> يظهر بعد الالتزام</span>}
        </div>
        {started ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead><tr><Th>الفئة</Th>{CATS.map((k) => <Th key={k.count} center>{k.label}</Th>)}<Th center>الإجمالي</Th></tr></thead>
              <tbody>
                {rfq.classes.map((c) => (
                  <tr key={c.id} className="hover:bg-paper">
                    <Td bold>{c.name}</Td>{CATS.map((k) => <Td key={k.count} center>{c[k.count]}</Td>)}<Td center bold>{c.totalMembers}</Td>
                  </tr>
                ))}
                <tr className="bg-[#F7F6F2]"><Td bold>الإجمالي</Td>{tot.map((n, i) => <Td key={i} center bold>{n}</Td>)}<Td center bold>{rfq.totalMembers}</Td></tr>
              </tbody>
            </table>
            {rfq.censusReview && (
              <div className="m-5 mt-0 rounded-xl bg-ask-bg px-4 py-3 text-sm leading-7 text-ask">
                <b>ملاحظات على ملف الموظفين أقرّها العميل أو اعترض عليها:</b>
                <div className="whitespace-pre-line">{rfq.censusReview}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-5 pb-5 text-sm text-muted">عدد الأعضاء لكل فئة حسب العلاقة (موظف، زوج، أبناء، والدان) يظهر بعد الالتزام بتسعير الطلب.</div>
        )}
      </Box>

      {/* Requested benefits: always visible */}
      <Box className="overflow-hidden !p-0">
        <div className="px-5 py-4 font-bold">المنافع المطلوبة لكل فئة</div>
        <BenefitTable classes={rfq.classes} benefitsOf={(c) => c.benefits} hospitals />
      </Box>

      {rfq.notes && (
        <Box className="flex flex-col gap-2">
          <span className="font-bold">ملاحظات العميل</span>
          <span className="text-ink-soft">{rfq.notes}</span>
          {rfq.notes.includes("██") && <span className="text-[13px] text-muted">تم حجب بيانات التواصل تلقائيًا من النص الحر.</span>}
        </Box>
      )}

      {/* Files and the commitment */}
      <Box className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="font-bold">ملفات الطلب</span>
          {started ? <Chip tone="green">متاحة</Chip> : <Chip tone="gray">مقفلة</Chip>}
        </div>
        <div className="flex flex-col gap-2.5">
          {[
            { name: "ملف الموظفين", desc: "مُخفى الهوية: الفئة والعلاقة والعدد، مع ملاحظات فحص الملف", href: "#census", kind: "census" },
            ...(rfq.renewal || !started ? [{ name: "تقرير المطالبات", desc: rfq.claimsFrom ? `${date(rfq.claimsFrom)} – ${date(rfq.claimsTo)}` : "آخر 30 شهرًا", href: "#claims", kind: "claims" }] : []),
            { name: "جدول منافع الوثيقة الحالية (ToB)", desc: "منافع الوثيقة الحالية لكل فئة", href: "#tob", kind: null },
            { name: "قالب عرض السعر", desc: "مُعبّأ مسبقًا بالفئات والعلاقات والمنافع المطلوبة", href: null, kind: "template" },
          ].map((f) => (
            <div key={f.name} className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line px-3.5 py-3">
              <div className="flex flex-col"><span className="font-semibold">{f.name}</span><span className="text-[13px] text-muted">{f.desc}</span></div>
              {started ? (
                <div className="flex gap-2">
                  {f.href && <a href={f.href}><Button variant="outline">عرض</Button></a>}
                  {f.kind && (
                    <Button variant="outline" onClick={() => download(`/insurer/rfqs/${id}/files/${f.kind}`, `${f.name.replace(/ /g, "_")}_${rfq.reference}.xlsx`).catch((e) => setError(e.message))}>
                      <Download size={16} /> تنزيل
                    </Button>
                  )}
                </div>
              ) : <Lock size={20} className="text-muted" aria-label="مقفل" />}
            </div>
          ))}
        </div>

        {!started && open && !confirm && (
          <div className="flex flex-col gap-3 border-t border-divider pt-4">
            <span className="text-sm text-ink-soft">التسعير اختياري. للاطلاع على الملفات وتقديم العرض، يلزم الالتزام بتسعير هذا الطلب، وسيظهر للعميل أنكم تعملون على تسعيره.</span>
            <div><Button onClick={() => setConfirm(true)}>الالتزام بتسعير هذا الطلب</Button></div>
          </div>
        )}
        {!started && open && confirm && (
          <div className="flex flex-col gap-3 rounded-xl bg-ask-bg px-[18px] py-4 text-ask">
            <span className="font-bold">تأكيد الالتزام</span>
            <span className="text-sm">بعد التأكيد لا يمكن الانسحاب من هذا الطلب. تُمنح مهلة 7 أيام لرفع عرض السعر (أو حتى آخر موعد لتقديم العروض إن كان أقرب)، وفي حال انتهاء المهلة دون رفع العرض يُسجَّل ذلك في سجل أدائكم.</span>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="danger" disabled={busy} onClick={commit}>تأكيد الالتزام</Button>
              <Button variant="outline" onClick={() => setConfirm(false)}>تراجع قبل الالتزام</Button>
            </div>
          </div>
        )}
        {!open && !started && <Chip tone="gray">الطلب مغلق</Chip>}
      </Box>

      {started && (
        <>
          <div id="claims" className="scroll-mt-6">
            <Box className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2"><span className="font-bold">تقرير المطالبات السابقة</span><AiTag label="مستخرج من التقرير" /></div>
              {claims ? (
                <>
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
                    <Kv k="فترة التقرير" v={`${claims.months} شهر`} sub={`${date(claims.from)} – ${date(claims.to)}`} box />
                    <Kv k="نسبة الخسارة (آخر سنة)" v={`${claims.lossRatioPercent}%`} box />
                    <Kv k="المطالبات المدفوعة (ر.س)" v={money(claims.claimsPaid)} box />
                    <Kv k="القسط (ر.س)" v={money(claims.premium)} box />
                  </div>
                  <table className="w-full border-collapse">
                    <thead><tr><Th>السنة</Th><Th center>القسط</Th><Th center>المطالبات</Th><Th center>نسبة الخسارة</Th></tr></thead>
                    <tbody>
                      {claims.years.map((y) => (
                        <tr key={y.label}><Td>{y.label}</Td><Td center>{money(y.premium)}</Td><Td center>{money(y.claimsPaid)}</Td><Td center bold>{y.lossRatioPercent}%</Td></tr>
                      ))}
                    </tbody>
                  </table>
                  {rfq.claimsFileName && <span className="text-[13px] text-muted">الملف: <span dir="ltr">{rfq.claimsFileName}</span></span>}
                </>
              ) : <span className="text-muted">جاري التحميل…</span>}
            </Box>
          </div>
          <div id="tob" className="scroll-mt-6">
            <Box className="overflow-hidden !p-0">
              <div className="px-5 py-4 font-bold">جدول منافع الوثيقة الحالية (ToB)</div>
              <BenefitTable classes={rfq.classes} benefitsOf={(c) => lastYearToB(c.name)} />
            </Box>
          </div>
        </>
      )}

      {/* Offer upload */}
      {canUpload && (
        <Box className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-bold">{quote ? "تحديث عرض السعر" : "رفع عرض السعر"}</span>
            <span className="text-[13px] text-muted">1) نزّلوا القالب وعبّئوه   2) ارفعوا ملف العرض وأدخلوا الإجمالي   3) راجعوا نتيجة الفحص وأكّدوا</span>
          </div>
          <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && onPdf(e.target.files[0])} />
          <div className={cx("flex flex-col items-center gap-3 rounded-xl border-2 border-dashed p-7 text-center", hasFile ? "border-mint-line bg-mint-soft" : "border-[#B9C7C7] bg-[#FAFCFC]")}>
            {hasFile ? <FileCheck2 size={28} className="text-brand" /> : <FileUp size={28} className="text-brand" />}
            <span className="text-ink-soft">{hasFile ? <span dir="ltr">{pdf?.name ?? quote?.offerFileName}</span> : "ارفعوا ملف عرض السعر (PDF)"}</span>
            <span className="text-[13px] text-muted">الفئات والشبكات والمنافع تُقرأ من الملف تلقائيًا وتُقارن بطلب العميل.</span>
            <Button variant={hasFile ? "outline" : "primary"} disabled={busy} onClick={() => fileRef.current?.click()}>{hasFile ? "استبدال الملف" : "اختيار ملف"}</Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="إجمالي السعر السنوي (ر.س، قبل الضريبة) *">
              <Input dir="ltr" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^\d.,]/g, ""))} />
            </Field>
            <Field label="صلاحية العرض (يوم)"><Input type="number" min={1} dir="ltr" value={validity} onChange={(e) => setValidity(Number(e.target.value))} /></Field>
            <Field label="ملاحظات للعميل"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="font-semibold">فحص العرض قبل إرساله</span>
              <Chip tone={failed ? "red" : "green"}>{failed ? `${failed} ${failed === 1 ? "نقص" : "نواقص"}` : "جاهز للرفع"}</Chip>
            </div>
            {checks.map((c, i) => (
              <div key={i} className="flex items-start gap-3 rounded-[10px] border border-line px-3.5 py-2.5">
                <Chip tone={c.ok ? "green" : "red"} wide>{c.ok ? "سليم" : "ناقص"}</Chip>
                <span className="text-sm">{c.text}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button disabled={busy || failed > 0} onClick={submit}>{quote ? "تأكيد تحديث العرض للعميل" : "تأكيد رفع العرض للعميل"}</Button>
            {editing && <Button variant="outline" onClick={() => setEditing(false)}>إلغاء التعديل</Button>}
          </div>
        </Box>
      )}

      {/* Offer summary */}
      {quote && !canUpload && (
        <Box className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="font-bold">عرضكم المرفوع</span>
            <span className="flex items-center gap-2">
              <Chip tone="gray">على نسخة الطلب {quote.rfqRevision}</Chip>
              {open && stage === "submitted" && <Button variant="outline" onClick={() => setEditing(true)}>تحديث العرض</Button>}
            </span>
          </div>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
            <Kv k="القسط قبل الضريبة" v={money(Math.round(quote.totalPremium))} box />
            <Kv k="ضريبة القيمة المضافة 15%" v={money(Math.round(quote.totalPremium * 0.15))} box />
            <Kv k="الإجمالي" v={money(Math.round(quote.totalPremium * 1.15))} box />
          </div>
          <span className="text-[13px] text-muted">الأرقام بالريال السعودي. لا تظهر لكم تفاصيل العروض الأخرى.{quote.offerFileName && <> · الملف: <span dir="ltr">{quote.offerFileName}</span></>}</span>
        </Box>
      )}
    </Shell>
  );
}

function BenefitTable({ classes, benefitsOf, hospitals }: { classes: RfqClass[]; benefitsOf: (c: RfqClass) => Benefits; hospitals?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead><tr><Th>المنفعة</Th>{classes.map((c) => <Th key={c.id} center>{c.name}</Th>)}</tr></thead>
        <tbody>
          {BENEFIT_ROWS.map((row) => (
            <tr key={row.label} className="hover:bg-paper"><Td bold>{row.label}</Td>{classes.map((c) => <Td key={c.id} center>{row.v(benefitsOf(c))}</Td>)}</tr>
          ))}
          {hospitals && (
            <tr className="hover:bg-paper"><Td bold>مستشفيات مفضّلة</Td>
              {classes.map((c) => <Td key={c.id} center small>{c.hospitals.length ? c.hospitals.map((h) => h.nameAr).join("، ") : "بدون تفضيل"}</Td>)}</tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Box({ children, className, id }: { children?: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={cx("rounded-[14px] border border-line bg-white p-5", className)}>{children}</section>;
}

function Th({ children, center }: { children: ReactNode; center?: boolean }) {
  return <th className={cx("whitespace-nowrap border-b border-line bg-[#F7F6F2] px-3.5 py-3 text-[13px] font-semibold text-muted", center ? "text-center" : "text-right")}>{children}</th>;
}

function Td({ children, center, bold, small }: { children: ReactNode; center?: boolean; bold?: boolean; small?: boolean }) {
  return <td className={cx("border-b border-[#EEECE6] px-3.5 py-3", small ? "text-[13px]" : "text-sm", center && "text-center", bold && "font-semibold")}>{children}</td>;
}

function Chip({ children, tone, wide }: { children: ReactNode; tone: "gray" | "green" | "red" | "amber" | "blue"; wide?: boolean }) {
  return <span className={cx("inline-flex items-center justify-center whitespace-nowrap rounded-full px-[11px] py-[3px] text-[13px] font-semibold", chip[tone], wide && "min-w-16")}>{children}</span>;
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="text-[26px] font-bold">{value}</div>
      {sub && <div className="text-[13px] text-muted">{sub}</div>}
    </div>
  );
}

function Kv({ k, v, sub, ltr, box }: { k: string; v: ReactNode; sub?: string; ltr?: boolean; box?: boolean }) {
  return (
    <div className={cx(box && "rounded-[10px] bg-[#F7F6F2] px-3.5 py-3")}>
      <div className="text-xs text-muted">{k}</div>
      <div className={cx(box ? "text-lg font-bold" : "")} dir={ltr ? "ltr" : undefined} style={ltr ? { textAlign: "right" } : undefined}>{v}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}
