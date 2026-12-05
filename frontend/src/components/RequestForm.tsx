"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, Check, MessageSquareWarning, Undo2, ArrowLeft, ArrowRight, ArrowUp, Building2, FileCheck2, FileText, History, Lock, Upload } from "lucide-react";
import { ApiError, api, download, post, put, upload } from "@/lib/api";
import { RULES, date, emptyBenefits, lastYearToB, money } from "@/lib/format";
import type { Benefits, CensusResult, ClaimsSummary, Hospital, Profile, Rfq, RoomType } from "@/lib/types";
import { PageHeader, Shell } from "./Shell";
import { AiTag, Alert, Button, Card, Field, Input, SectionTitle, Select, cx } from "./ui";

interface ClassDraft {
  id: number | null;
  name: string;
  benefits: Benefits;
  hospitalIds: number[];
  employees: number;
  spouses: number;
  children: number;
  seniors: number;
}

const CENSUS = [
  { key: "employees", label: "موظف" },
  { key: "spouses", label: "زوج/زوجة" },
  { key: "children", label: "أطفال" },
  { key: "seniors", label: "أب/أم" },
] as const;

const ROOMS: { value: RoomType; label: string }[] = [
  { value: "SUITE", label: "جناح" },
  { value: "PRIVATE", label: "غرفة خاصة" },
  { value: "SEMI_PRIVATE", label: "شبه خاصة" },
  { value: "SHARED", label: "مشتركة" },
];
const STEPS = ["الموظفين", "الخبرة التأمينية السابقة", "المنافع المطلوبة", "مراجعة واعتماد"];

/** How the client resolved a census problem without fixing the file. */
type Resolution = { kind: "ack" | "dispute"; note: string };
const FEE = 99;

const members = (c: ClassDraft) => c.employees + c.spouses + c.children + c.seniors;
const blank = (name: string): ClassDraft => ({ id: null, name, benefits: emptyBenefits(), hospitalIds: [], employees: 0, spouses: 0, children: 0, seniors: 0 });
const monthsBetween = (from: string, to: string) => {
  const a = new Date(from), b = new Date(to);
  b.setDate(b.getDate() + 1);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
};

/** Problems with one class's benefits against the regulatory floors; empty when valid. */
function benefitProblems(c: ClassDraft): string[] {
  const b = c.benefits, p: string[] = [];
  if (!b.annualLimit) p.push("الحد السنوي");
  if (!b.roomType) p.push("نوع الغرفة");
  if ((b.dentalLimit ?? 0) < RULES.dentalMin) p.push(`الأسنان (الحد الأدنى ${money(RULES.dentalMin)})`);
  if ((b.opticalLimit ?? 0) < RULES.opticalMin) p.push(`النظارات (الحد الأدنى ${money(RULES.opticalMin)})`);
  if ((b.maternityLimit ?? 0) < RULES.maternityMin) p.push(`الولادة (الحد الأدنى ${money(RULES.maternityMin)})`);
  if (b.opCopayPercent == null || !RULES.copayOptions.includes(b.opCopayPercent)) p.push("نسبة التحمل");
  if (b.opCopayPercent && !RULES.capOptions.includes(b.opCopayCap ?? -1)) p.push("سقف التحمل");
  return p;
}

/** Company request wizard: claims history, employees (from Excel), benefits per class, review. Also edits an open request as a new revision. */
export function RequestForm({ existing }: { existing?: Rfq }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [others, setOthers] = useState(0);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [claims, setClaims] = useState<ClaimsSummary | null>(
    existing?.claimsFileName && existing.claimsFrom && existing.claimsTo && existing.policyStart
      ? { fileName: existing.claimsFileName, from: existing.claimsFrom, to: existing.claimsTo, months: monthsBetween(existing.claimsFrom, existing.claimsTo),
          policyStart: existing.policyStart, currentInsurer: "", members: existing.totalMembers, claimsPaid: 0, premium: 0, lossRatioPercent: 0, years: [], extractedByAi: false }
      : null,
  );
  const [classes, setClasses] = useState<ClassDraft[]>(
    existing
      ? existing.classes.map((c) => ({
          id: c.id, name: c.name, benefits: { ...emptyBenefits(), ...c.benefits }, hospitalIds: c.hospitals.map((h) => h.id),
          employees: c.employees, spouses: c.spouses, children: c.children, seniors: c.seniors,
        }))
      : [],
  );
  const [step, setStep] = useState(0);
  const [active, setActive] = useState(0);
  const [census, setCensus] = useState<CensusResult | null>(null);
  const [openIssue, setOpenIssue] = useState<string | null>(null);
  const [resolved, setResolved] = useState<Record<string, Resolution>>({});
  const [disputing, setDisputing] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const censusRef = useRef<HTMLInputElement>(null);
  const claimsRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<Profile>("/client/profile").then(setProfile).catch((e) => setError(e.message));
    api<Hospital[]>("/hospitals").then(setHospitals).catch(() => {});
    api<Rfq[]>("/client/rfqs").then((rs) => setOthers(rs.filter((r) => r.id !== existing?.id).length)).catch(() => {});
  }, [existing?.id]);

  const isOpen = existing?.status === "OPEN";
  const revision = existing?.revision ?? 1;
  const total = classes.reduce((s, c) => s + members(c), 0);
  const originalTotal = existing?.totalMembers ?? 0;
  const tooBigChange = isOpen && originalTotal > 0 && Math.abs(total - originalTotal) * 10 > originalTotal;
  const cls = classes[Math.min(active, Math.max(classes.length - 1, 0))];
  const update = (i: number, patch: Partial<ClassDraft>) => setClasses((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setBenefit = (patch: Partial<Benefits>) => update(active, { benefits: { ...cls.benefits, ...patch } });

  // Problems in the uploaded census file block the employees step until fixed, acknowledged or disputed. INFO notes never block.
  const warnings = (census?.issues ?? []).filter((i) => i.severity === "WARN");
  const openIssues = warnings.filter((i) => !resolved[i.key]);
  const censusReview = census
    ? warnings.map((i) => {
        const r = resolved[i.key];
        return `• ${i.titleAr}${i.rows.length ? ` (صفوف ${i.rows.slice(0, 15).join("، ")}${i.rows.length > 15 ? " …" : ""})` : ""}: ${r?.kind === "dispute" ? `اعترض العميل: ${r.note}` : "أقرّ العميل بالملاحظة"}`;
      }).join("\n")
    : null;

  // What blocks each step, in order. "Next" stays disabled until its step is clear.
  const blockers = (() => {
    const required = profile?.requiredClaimsMonths ?? 30;
    return [
      [
        ...(classes.length === 0 ? ["ارفعوا ملف الموظفين (Excel)"] : []),
        ...(classes.length > 0 && total === 0 ? ["لا يحتوي ملف الموظفين على أعضاء"] : []),
        ...(openIssues.length > 0 ? [`توجد ${openIssues.length} ملاحظات على ملف الموظفين: يُرجى تصحيحها وإعادة رفع الملف، أو الإقرار بها، أو الاعتراض عليها`] : []),
        ...(tooBigChange ? [`عدد الأعضاء تغيّر من ${originalTotal} إلى ${total} (أكثر من 10%)، وهذا يتطلب طلبًا جديدًا`] : []),
      ],
      [
        ...(!profile?.complete ? ["أكملوا ملف الشركة (السجل التجاري، القطاع، المنطقة، تاريخ التأسيس)"] : []),
        ...(!claims ? ["أرفقوا تقرير المطالبات السابقة (PDF)"] : []),
        ...(claims && claims.months < required ? [`تقرير المطالبات يغطي ${claims.months} شهر، والمطلوب ${required} شهر`] : []),
      ],
      classes.flatMap((c) => benefitProblems(c).map((p) => `فئة ${c.name}: ${p}`)),
    ];
  })();
  const firstBlocked = blockers.findIndex((b) => b.length > 0);
  const canReach = (i: number) => firstBlocked === -1 || i <= firstBlocked;

  async function onClaims(file: File) {
    setError(null);
    setBusy(true);
    try {
      setClaims(await upload<ClaimsSummary>("/client/claims/extract", file));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر قراءة الملف");
    } finally {
      setBusy(false);
      if (claimsRef.current) claimsRef.current.value = "";
    }
  }

  async function onCensus(file: File) {
    setError(null);
    setBusy(true);
    try {
      const res = await upload<CensusResult>("/client/census/check", file);
      setCensus(res);
      setResolved({});
      setDisputing(null);
      setClasses((cs) => {
        const byName = new Map(cs.map((c) => [c.name.trim().toLowerCase(), c]));
        const next = res.classes.map((u) => {
          const prev = byName.get(u.name.trim().toLowerCase());
          return { ...(prev ?? blank(u.name)), name: u.name, employees: u.employees, spouses: u.spouses, children: u.children, seniors: u.seniors };
        });
        // Classes insurers already priced cannot disappear: keep them with zero members.
        const kept = cs.filter((c) => c.id != null && !next.some((n) => n.id === c.id)).map((c) => ({ ...c, employees: 0, spouses: 0, children: 0, seniors: 0 }));
        return [...next, ...kept];
      });
      setActive(0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر رفع الملف");
    } finally {
      setBusy(false);
      if (censusRef.current) censusRef.current.value = "";
    }
  }

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= classes.length) return;
    const next = [...classes];
    [next[i], next[j]] = [next[j], next[i]];
    setClasses(next);
  }

  async function save(publish: boolean) {
    setError(null);
    setBusy(true);
    const body = {
      title: existing?.title ?? null, policyStart: claims?.policyStart ?? null, deadline: null, notes: existing?.notes ?? null,
      claimsFileName: claims?.fileName ?? null, claimsFrom: claims?.from ?? null, claimsTo: claims?.to ?? null, censusReview,
      classes: classes.map((c) => ({
        id: c.id, name: c.name, benefits: { ...c.benefits, opCopayCap: c.benefits.opCopayPercent ? c.benefits.opCopayCap : 0 }, hospitalIds: c.hospitalIds,
        employees: c.employees, spouses: c.spouses, children: c.children, seniors: c.seniors,
      })),
    };
    try {
      let saved: Rfq;
      if (existing) {
        saved = await put<Rfq>(`/client/rfqs/${existing.id}`, body);
        if (publish && existing.status === "DRAFT") saved = await post<Rfq>(`/client/rfqs/${existing.id}/publish`);
      } else {
        saved = await post<Rfq>(`/client/rfqs?publish=${publish}`, body);
      }
      router.push(`/client/rfqs/${saved.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر الحفظ");
      setBusy(false);
    }
  }

  const go = (i: number) => { if (canReach(i)) { setStep(i); setError(null); window.scrollTo({ top: 0, behavior: "smooth" }); } };

  return (
    <Shell badge={<span className="rounded-full bg-mint px-3 py-1.5 text-[13px] font-semibold text-brand-dark">{existing?.status === "OPEN" ? "مفتوح للتسعير" : "مسودة"} · نسخة {revision}</span>}>
      <PageHeader
        title={existing ? (isOpen ? "تعديل الطلب" : "إكمال الطلب") : "طلب تأمين طبي جديد"}
        sub={isOpen ? "أي تعديل يُصدر نسخة جديدة من الطلب وتُنبَّه به جميع شركات التأمين." : "أربع خطوات، يصل بعدها طلبكم إلى جميع شركات التأمين بالصيغة نفسها."}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StepNav current={step} canReach={canReach} onGo={go} />
        <span className="text-[13px] text-muted">الحقول المعلّمة بـ * إلزامية</span>
      </div>
      {error && <Alert>{error}</Alert>}

      {/* Step 2: claims history (company data comes from the profile) */}
      {step === 1 && (
        <>
          <Card>
            <SectionTitle aside={<Link href="/client/profile" className="text-sm font-semibold">تعديل ملف الشركة</Link>}>بيانات الشركة</SectionTitle>
            {profile ? (
              <div className="grid gap-3 sm:grid-cols-5">
                <Info label="الشركة" value={profile.name} />
                <Info label="السجل التجاري" value={profile.crNumber ?? "—"} ltr />
                <Info label="القطاع" value={profile.sector ?? "—"} />
                <Info label="المنطقة" value={profile.city ?? "—"} />
                <Info label="تاريخ التأسيس" value={date(profile.foundedOn)} />
              </div>
            ) : <div className="text-muted">جاري التحميل…</div>}
            {profile && !profile.complete && <div className="mt-3"><Alert tone="amber">ملف الشركة ناقص. <Link href="/client/profile" className="font-bold">أكملوه من هنا</Link> قبل إرسال الطلب.</Alert></div>}
          </Card>

          <Card className="flex flex-col gap-4">
            <SectionTitle aside={<AiTag label="قراءة تلقائية" />}>تقرير المطالبات السابقة (Claims Experience) *</SectionTitle>
            <p className="text-[15px] leading-7 text-ink-soft">
              {profile?.exemptFromThirtyMonths
                ? <>عمر شركتكم أقل من سنتين ونصف، لذا فأنتم <b>معفون من شرط الثلاثين شهرًا</b>: أرفقوا المطالبات من تاريخ التأسيس حتى اليوم ({profile.requiredClaimsMonths} شهر تقريبًا).</>
                : <>ارفعوا تقرير المطالبات لآخر <b>30 شهر</b> من شركة التأمين الحالية. يقرأ الوكيل الذكي صيغ التقارير المختلفة، ويستخرج منها فترة التغطية وتاريخ بداية الوثيقة الجديدة وجدول منافعكم الحالي.</>}
            </p>
            <input ref={claimsRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && onClaims(e.target.files[0])} />
            <UploadBox
              done={!!claims}
              icon={claims ? <FileCheck2 size={28} className="text-brand" /> : <FileText size={28} className="text-brand" />}
              title={claims ? <span dir="ltr">{claims.fileName}</span> : "ارفعوا تقرير المطالبات (PDF)"}
              sub={claims ? `يغطي ${claims.months} شهر · من ${date(claims.from)} إلى ${date(claims.to)}` : "تقرير الخبرة التأمينية من شركة التأمين الحالية"}
              action={<Button variant="outline" disabled={busy} onClick={() => claimsRef.current?.click()}>{claims ? "استبدال الملف" : "رفع التقرير"}</Button>}
            />
            {claims && (
              <div className="grid gap-3 sm:grid-cols-4">
                <Info label="بداية الوثيقة الجديدة" value={date(claims.policyStart)} note="مستخرج من التقرير" strong />
                <Info label="فترة المطالبات" value={`${claims.months} شهر`} note={claims.months >= (profile?.requiredClaimsMonths ?? 30) ? "✓ تغطي المطلوب" : "أقل من المطلوب"} />
                {claims.currentInsurer && <Info label="شركة التأمين الحالية" value={claims.currentInsurer} />}
                {claims.lossRatioPercent > 0 && <Info label="نسبة الخسارة (آخر سنة)" value={`${claims.lossRatioPercent}%`} note={<Link href="/insights">تفاصيل أداء الوثيقة</Link>} />}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Step 1: employees, read-only from the Excel file */}
      {step === 0 && (
        <Card className="flex flex-col gap-4">
          <SectionTitle aside={<button type="button" className="text-sm font-semibold text-brand hover:text-brand-dark" onClick={() => download("/client/census/template", "قالب_الأعضاء.xlsx").catch((e) => setError(e.message))}>تحميل قالب Excel</button>}>
            الموظفين *
          </SectionTitle>
          <input ref={censusRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && onCensus(e.target.files[0])} />
          <UploadBox
            done={!!census}
            icon={census ? <FileCheck2 size={28} className="text-brand" /> : <Upload size={28} className="text-brand" />}
            title={census ? <span dir="ltr">{census.fileName}</span> : classes.length ? "الأعداد الحالية من آخر ملف مرفوع" : "ارفعوا ملف الموظفين (Excel)"}
            sub={census
              ? <>تم الرفع · {census.total} عضو · لا تظهر الأسماء لشركات التأمين{census.issues.length > 0 && <b className="mr-1 text-note-strong">· {census.issues.length} ملاحظات</b>}</>
              : "الفئة، صلة القرابة، تاريخ الميلاد. تُحتسب الأعداد من الملف ولا تُعدَّل يدويًا."}
            action={<Button variant="outline" disabled={busy} onClick={() => censusRef.current?.click()}>{census || classes.length ? "رفع ملف محدّث" : "رفع الملف"}</Button>}
          />

          {classes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-[15px]">
                <thead>
                  <tr className="bg-canvas text-ink-soft">
                    <th className="w-20 px-2 py-2.5 font-semibold">الترتيب</th>
                    <th className="px-3 py-2.5 text-right font-semibold">الفئة</th>
                    {CENSUS.map((c) => <th key={c.key} className="px-3 py-2.5 font-semibold">{c.label}</th>)}
                    <th className="px-3 py-2.5 font-semibold">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="text-center">
                  {classes.map((c, i) => (
                    <tr key={c.name + i} className="border-b border-divider">
                      <td className="px-2 py-2">
                        <div className="flex justify-center gap-1">
                          <button aria-label="رفع الفئة" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-brand hover:bg-mint disabled:text-line-strong"><ArrowUp size={16} /></button>
                          <button aria-label="تنزيل الفئة" disabled={i === classes.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-brand hover:bg-mint disabled:text-line-strong"><ArrowDown size={16} /></button>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">{c.name}</td>
                      {CENSUS.map((k) => <td key={k.key} className="px-3 py-2">{c[k.key]}</td>)}
                      <td className="px-3 py-2 font-bold">{members(c)}</td>
                    </tr>
                  ))}
                  <tr className="bg-canvas font-bold">
                    <td />
                    <td className="px-3 py-2.5 text-right">المجموع</td>
                    {CENSUS.map((k) => <td key={k.key}>{classes.reduce((s, c) => s + c[k.key], 0)}</td>)}
                    <td>{total}</td>
                  </tr>
                </tbody>
              </table>
              <div className="mt-2 flex items-center gap-1.5 text-[13px] text-muted"><Lock size={13} /> الأعداد مقفلة لأنها من ملف Excel. رتّبوا الفئات بالأسهم، والترتيب ينطبق على المنافع والمقارنة.</div>
            </div>
          )}

          {tooBigChange && (
            <Alert>
              عدد الأعضاء تغيّر من <b>{originalTotal}</b> إلى <b>{total}</b>، أكثر من 10%. التغيير بهذا الحجم يغيّر المخاطر، فيحتاج{" "}
              <Link href="/client/rfqs/new" className="font-bold">طلب جديد</Link> بدل تعديل هذا الطلب.
            </Alert>
          )}
          {isOpen && !tooBigChange && census && <Alert tone="amber">التعديل ضمن حد 10% ({originalTotal} ← {total} عضو)، لذا تصدر النسخة {revision + 1} من الطلب نفسه.</Alert>}

          {census && census.issues.length > 0 && (
            <div className={cx("flex flex-col gap-3 rounded-xl border p-4", openIssues.length ? "border-note-line bg-note" : "border-mint-line bg-mint-soft")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-note-text">
                  {openIssues.length ? <AlertTriangle size={20} className="text-note-strong" /> : <Check size={20} className="text-brand" />}
                  فحص الملف: {warnings.length ? (openIssues.length ? `${openIssues.length} من ${warnings.length} ملاحظات تحتاج قرار` : "كل الملاحظات لها قرار") : "ملاحظات للعلم"}
                </div>
                <div className="flex items-center gap-2">
                  {openIssues.length > 1 && (
                    <Button variant="secondary" className="px-3 py-1.5 text-sm"
                      onClick={() => setResolved((r) => ({ ...r, ...Object.fromEntries(openIssues.map((i) => [i.key, { kind: "ack" as const, note: "" }])) }))}>
                      <Check size={14} /> أقرّ بكل الملاحظات
                    </Button>
                  )}
                  <AiTag label="فحص تلقائي" />
                </div>
              </div>
              {census.issues.map((iss) => {
                const r = resolved[iss.key];
                const info = iss.severity === "INFO";
                return (
                  <div key={iss.key} className={cx("rounded-[10px] border bg-white px-3.5 py-3", r ? "border-mint-line" : info ? "border-line" : "border-[#F3E2BD]")}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-semibold">
                          {iss.titleAr}
                          {info && <span className="rounded-md bg-canvas px-2 py-0.5 text-xs font-semibold text-muted">للعلم</span>}
                          {r?.kind === "ack" && <span className="rounded-md bg-mint px-2 py-0.5 text-xs font-semibold text-brand-dark">أقرّيتم بها</span>}
                          {r?.kind === "dispute" && <span className="rounded-md bg-up-bg px-2 py-0.5 text-xs font-semibold text-up">اعترضتم عليها</span>}
                        </div>
                        <div className="text-[13px] leading-relaxed text-muted">{iss.detailAr}</div>
                        {r?.kind === "dispute" && <div className="mt-1 text-[13px] text-up">اعتراضكم: {r.note}</div>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {iss.rows.length > 0 && (
                          <button className="whitespace-nowrap text-sm font-bold text-brand" onClick={() => setOpenIssue(openIssue === iss.key ? null : iss.key)}>
                            {openIssue === iss.key ? "إخفاء الصفوف" : `عرض الصفوف (${iss.count})`}
                          </button>
                        )}
                        {!info && (r ? (
                          <Button variant="ghost" className="px-2.5 py-1 text-sm" onClick={() => setResolved((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== iss.key)))}><Undo2 size={14} /> تراجع</Button>
                        ) : disputing !== iss.key && (
                          <>
                            <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setResolved((x) => ({ ...x, [iss.key]: { kind: "ack", note: "" } }))}>
                              <Check size={14} /> أقرّ وأكمل
                            </Button>
                            <Button variant="ghost" className="px-3 py-1.5 text-sm" onClick={() => { setDisputing(iss.key); setDraftNote(""); }}>
                              <MessageSquareWarning size={14} /> اعتراض
                            </Button>
                          </>
                        ))}
                      </div>
                    </div>
                    {openIssue === iss.key && <div className="mt-2 text-[13px] text-ink-soft">صفوف الملف: <span dir="ltr">{iss.rows.slice(0, 40).join("، ")}{iss.rows.length > 40 ? " …" : ""}</span></div>}
                    {disputing === iss.key && (
                      <div className="mt-3 flex flex-col gap-2 rounded-lg bg-canvas p-3">
                        <label className="text-sm font-semibold">ليش البيانات صحيحة؟ *</label>
                        <textarea rows={2} value={draftNote} onChange={(e) => setDraftNote(e.target.value)} placeholder="مثال: الموظف متدرب ضمن برنامج تدريب صيفي، وتاريخ ميلاده صحيح"
                          className="w-full rounded-[10px] border border-line-strong bg-white px-3 py-2 text-[15px] outline-none focus:border-brand" />
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setDisputing(null)}>إلغاء</Button>
                          <Button className="px-3 py-1.5 text-sm" disabled={draftNote.trim().length < 5}
                            onClick={() => { setResolved((x) => ({ ...x, [iss.key]: { kind: "dispute", note: draftNote.trim() } })); setDisputing(null); }}>
                            إرسال الاعتراض
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <div className="text-[13px] leading-6 text-note-text">
                يُفضَّل تصحيح الملف وإعادة رفعه. وفي حال الرغبة في المتابعة بالملف نفسه، يُرجى الإقرار بالملاحظة أو الاعتراض عليها:
                يصل قراركم إلى شركات التأمين مع بيانات الموظفين، لتسعّر على بيّنة.
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Step 3: benefits per class */}
      {step === 2 && cls && (
        <Card className="flex flex-col gap-5">
          <SectionTitle
            aside={
              <div role="tablist" className="flex flex-wrap gap-1.5 rounded-[10px] bg-canvas p-1">
                {classes.map((c, i) => (
                  <button key={c.name + i} type="button" onClick={() => setActive(i)}
                    className={cx("rounded-lg px-4 py-2", i === active ? "bg-white font-bold text-brand-dark shadow-sm" : "text-muted", benefitProblems(c).length > 0 && i !== active && "text-down")}>
                    {c.name}
                  </button>
                ))}
              </div>
            }
          >
            المنافع المطلوبة · فئة {cls.name}
          </SectionTitle>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#A9BEF5] bg-[#F5F8FF] px-4 py-3">
            <div className="flex items-center gap-2 text-[15px] text-up"><History size={18} /> يتوفر لديكم جدول منافع الوثيقة الحالية (ToB) من تقرير المطالبات.</div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setBenefit(lastYearToB(cls.name))}>تعبئة هذه الفئة</Button>
              <Button variant="dark" onClick={() => setClasses(classes.map((c) => ({ ...c, benefits: lastYearToB(c.name) })))}>تعبئة جميع الفئات من منافع الوثيقة الحالية</Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="الحد السنوي للعضو *">
              <Select value={cls.benefits.annualLimit ?? ""} onChange={(e) => setBenefit({ annualLimit: Number(e.target.value) })}>
                {RULES.annualLimitOptions.map((v) => <option key={v} value={v}>{money(v)} ريال</option>)}
              </Select>
            </Field>
            <Field label="الغرفة *">
              <Select value={cls.benefits.roomType ?? "SHARED"} onChange={(e) => setBenefit({ roomType: e.target.value as RoomType })}>
                {ROOMS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
            </Field>
            <MinField label="الولادة (إلزامية) *" min={RULES.maternityMin} value={cls.benefits.maternityLimit} onChange={(v) => setBenefit({ maternityLimit: v })} />
            <MinField label="الأسنان *" min={RULES.dentalMin} value={cls.benefits.dentalLimit} onChange={(v) => setBenefit({ dentalLimit: v })} />
            <MinField label="النظارات *" min={RULES.opticalMin} value={cls.benefits.opticalLimit} onChange={(v) => setBenefit({ opticalLimit: v })} />
            <Field label="نسبة التحمل (حد أقصى 20%) *">
              <Select value={cls.benefits.opCopayPercent ?? 0} onChange={(e) => {
                const pct = Number(e.target.value);
                setBenefit({ opCopayPercent: pct, opCopayCap: pct === 0 ? 0 : RULES.capOptions.includes(cls.benefits.opCopayCap ?? -1) ? cls.benefits.opCopayCap : 100 });
              }}>
                {RULES.copayOptions.map((v) => <option key={v} value={v}>{v === 0 ? "بدون تحمل (Nil)" : `${v}%`}</option>)}
              </Select>
            </Field>
            <Field label="سقف التحمل للزيارة *" hint={cls.benefits.opCopayPercent ? "حد أقصى 300 ريال" : "مقفل لأن التحمل Nil"}>
              <Select disabled={!cls.benefits.opCopayPercent} value={cls.benefits.opCopayPercent ? cls.benefits.opCopayCap ?? "" : 0}
                onChange={(e) => setBenefit({ opCopayCap: Number(e.target.value) })}>
                {!cls.benefits.opCopayPercent && <option value={0}>0 ريال</option>}
                {cls.benefits.opCopayPercent ? <option value="" disabled>اختاروا السقف</option> : null}
                {RULES.capOptions.map((v) => <option key={v} value={v}>{v} ريال</option>)}
              </Select>
            </Field>
          </div>

          <PreferredHospitals all={hospitals} city={profile?.city ?? null} selected={cls.hospitalIds} onChange={(ids) => update(active, { hospitalIds: ids })} />

          {classes.length > 1 && (
            <button className="self-start text-sm font-semibold text-brand" onClick={() => setClasses(classes.map((c) => ({ ...c, benefits: { ...cls.benefits }, hospitalIds: [...cls.hospitalIds] })))}>
              نسخ منافع فئة {cls.name} لكل الفئات
            </button>
          )}
        </Card>
      )}

      {/* Step 4: review */}
      {step === 3 && (
        <Card className="flex flex-col gap-4">
          <SectionTitle>مراجعة واعتماد</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-4">
            <Info label="إجمالي الأعضاء" value={String(total)} strong />
            <Info label="الفئات" value={String(classes.length)} />
            <Info label="بداية الوثيقة" value={date(claims?.policyStart)} />
            <Info label="تقرير المطالبات" value={`${claims?.months ?? 0} شهر`} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">الفئة</th><th>الأعضاء</th><th>الحد السنوي</th><th>الغرفة</th><th>الولادة</th><th>الأسنان</th><th>النظارات</th><th>التحمل</th><th>السقف</th><th>مستشفيات مفضّلة</th></tr></thead>
              <tbody className="text-center">
                {classes.map((c) => (
                  <tr key={c.name} className="border-b border-divider">
                    <td className="px-3 py-2 text-right font-semibold">{c.name}</td>
                    <td>{members(c)}</td>
                    <td>{money(c.benefits.annualLimit)}</td>
                    <td>{ROOMS.find((r) => r.value === c.benefits.roomType)?.label ?? "—"}</td>
                    <td>{money(c.benefits.maternityLimit)}</td>
                    <td>{money(c.benefits.dentalLimit)}</td>
                    <td>{money(c.benefits.opticalLimit)}</td>
                    <td>{c.benefits.opCopayPercent ? `${c.benefits.opCopayPercent}%` : "Nil"}</td>
                    <td>{c.benefits.opCopayPercent ? c.benefits.opCopayCap : 0}</td>
                    <td>{c.hospitalIds.length || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {warnings.length > 0 && (
            <Alert tone="amber">
              <b>ملاحظات ملف الموظفين التي أقررتم بها أو اعترضتم عليها ({warnings.length}):</b> ستظهر لشركات التأمين مع قراركم.
              <ul className="mt-1 list-inside list-disc">
                {warnings.map((i) => <li key={i.key}>{i.titleAr}: {resolved[i.key]?.kind === "dispute" ? `اعتراض (${resolved[i.key].note})` : "إقرار"}</li>)}
              </ul>
            </Alert>
          )}
          {!existing && (
            <div className="flex items-center justify-between rounded-xl border border-line bg-canvas px-4 py-3 text-[15px]">
              <span>رسوم الطلب</span>
              {others === 0
                ? <b className="text-brand">مجاني · الطلب الأول على قارن</b>
                : <b>{FEE} ريال رسوم رمزية <span className="text-[13px] font-normal text-muted">(الطلب الأول مجاني، والطلبات اللاحقة برسوم رمزية)</span></b>}
            </div>
          )}
          <Alert tone="green">
            {isOpen ? `بعد الاعتماد تصدر النسخة ${revision + 1}، وتُنبَّه جميع شركات التأمين لتحديث عروضها.` : "بعد الاعتماد يصل الطلب إلى جميع شركات التأمين المشاركة بالصيغة نفسها."}
            {" "}أي تعديل لاحق على أعداد الأعضاء يتجاوز 10% يتطلب طلبًا جديدًا.
          </Alert>
        </Card>
      )}

      {/* Footer navigation */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          {step > 0 && <Button variant="secondary" onClick={() => go(step - 1)}><ArrowRight size={16} /> السابق</Button>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {step < 3 && blockers[step].length > 0 && <span className="text-sm text-down">{blockers[step][0]}{blockers[step].length > 1 && ` (+${blockers[step].length - 1})`}</span>}
          {!isOpen && step === 3 && <Button variant="secondary" disabled={busy} onClick={() => save(false)}>حفظ كمسودة</Button>}
          {step < 3 ? (
            <Button disabled={blockers[step].length > 0} onClick={() => go(step + 1)}>التالي <ArrowLeft size={16} /></Button>
          ) : (
            <Button disabled={busy || firstBlocked !== -1} onClick={() => save(true)} className="px-5">
              {isOpen ? `اعتماد نسخة ${revision + 1} وإبلاغ شركات التأمين` : "اعتماد وإرسال لكل شركات التأمين"}
            </Button>
          )}
        </div>
      </div>
    </Shell>
  );
}

function StepNav({ current, canReach, onGo }: { current: number; canReach: (i: number) => boolean; onGo: (i: number) => void }) {
  return (
    <ol className="flex flex-wrap gap-2">
      {STEPS.map((s, i) => (
        <li key={s}>
          <button type="button" disabled={!canReach(i)} onClick={() => onGo(i)}
            className={cx("flex items-center gap-2 rounded-full px-3.5 py-2 text-sm disabled:cursor-not-allowed",
              i < current && "bg-brand font-semibold text-white",
              i === current && "border-2 border-brand bg-white py-1.5 font-semibold text-brand-dark",
              i > current && "border border-line-strong bg-white py-[7px] text-muted")}>
            <span className={cx("grid h-5 w-5 place-items-center rounded-full text-xs", i < current ? "bg-white/25" : i === current ? "bg-mint" : "bg-canvas")}>{i < current ? "✓" : i + 1}</span>
            {s}
          </button>
        </li>
      ))}
    </ol>
  );
}

function UploadBox({ done, icon, title, sub, action }: { done: boolean; icon: ReactNode; title: ReactNode; sub: ReactNode; action: ReactNode }) {
  return (
    <div className={cx("flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed p-5", done ? "border-mint-line bg-mint-soft" : "border-line-strong bg-canvas")}>
      <div className="flex items-center gap-3">
        {icon}
        <div>
          <div className="font-semibold">{title}</div>
          <div className="text-[13px] text-muted">{sub}</div>
        </div>
      </div>
      {action}
    </div>
  );
}

function Info({ label, value, note, strong, ltr }: { label: string; value: string; note?: ReactNode; strong?: boolean; ltr?: boolean }) {
  return (
    <div className={cx("rounded-lg px-4 py-3", strong ? "bg-brand text-white" : "bg-canvas")}>
      <div className={cx("text-[13px]", strong ? "text-white/80" : "text-muted")}>{label}</div>
      <div className="text-lg font-bold" dir={ltr ? "ltr" : undefined} style={ltr ? { textAlign: "right" } : undefined}>{value}</div>
      {note && <div className={cx("text-[12px]", strong ? "text-white/80" : "text-muted")}>{note}</div>}
    </div>
  );
}

/** A number the client may raise above a regulatory floor but never lower. */
function MinField({ label, min, value, onChange }: { label: string; min: number; value: number | null; onChange: (v: number | null) => void }) {
  const low = value == null || value < min;
  return (
    <Field label={label} hint={`الحد الأدنى ${money(min)} ريال · يمكنكم زيادته`}>
      <Input type="number" min={min} step={500} dir="ltr" value={value ?? ""} className={cx(low && "border-red-400 bg-down-bg")}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        onBlur={() => low && onChange(min)} />
    </Field>
  );
}

/** Optional preferred hospitals: toggle chips, the company's region first. */
function PreferredHospitals({ all, city, selected, onChange }: { all: Hospital[]; city: string | null; selected: number[]; onChange: (ids: number[]) => void }) {
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const sorted = [...all].sort((a, b) => Number(b.city === city) - Number(a.city === city) || (a.tier ?? 9) - (b.tier ?? 9));
  const list = sorted.filter((h) => !q.trim() || h.nameAr.includes(q) || h.city.includes(q) || h.nameEn.toLowerCase().includes(q.toLowerCase()));
  const shown = showAll || q ? list : list.slice(0, 12);
  const toggle = (id: number) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-[15px] font-bold"><Building2 size={18} className="text-brand" /> المستشفيات المفضّلة <span className="text-[13px] font-normal text-muted">(اختياري)</span></div>
          <div className="text-[13px] text-muted">اختاروا المستشفيات التي تفضّلون إدراجها في الشبكة، وتوضّح شركات التأمين المشمول منها في عروضها.</div>
        </div>
        <Input className="max-w-56" placeholder="بحث…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {shown.map((h) => {
          const on = selected.includes(h.id);
          return (
            <button key={h.id} type="button" onClick={() => toggle(h.id)}
              className={cx("rounded-full border px-3 py-1.5 text-sm", on ? "border-brand bg-mint font-semibold text-brand-dark" : "border-line-strong bg-white text-ink-soft hover:bg-canvas")}>
              {on && "✓ "}{h.nameAr}
            </button>
          );
        })}
      </div>
      {!q && list.length > 12 && <button className="self-start text-sm font-semibold text-brand" onClick={() => setShowAll(!showAll)}>{showAll ? "عرض أقل" : `عرض كل المستشفيات (${list.length})`}</button>}
    </div>
  );
}
