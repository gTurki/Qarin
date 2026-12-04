"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileCheck2, Plus, Trash2, Upload, X } from "lucide-react";
import { ApiError, api, download, post, put, upload } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { emptyBenefits, money } from "@/lib/format";
import type { Benefits, CensusResult, Hospital, Rfq, RoomType } from "@/lib/types";
import { PageHeader, Shell } from "./Shell";
import { AiTag, Alert, Button, Card, Field, Input, SectionTitle, Select, Steps, cx } from "./ui";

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
  { key: "seniors", label: "فوق 65" },
] as const;

const ROOMS: { value: RoomType; label: string }[] = [
  { value: "SUITE", label: "جناح" },
  { value: "PRIVATE", label: "غرفة خاصة" },
  { value: "SEMI_PRIVATE", label: "شبه خاصة" },
  { value: "SHARED", label: "مشتركة" },
];
const REGIONS = ["الوسطى", "الشرقية", "الغربية", "الشمالية", "الجنوبية"];

const members = (c: ClassDraft) => c.employees + c.spouses + c.children + c.seniors;
const blank = (name: string): ClassDraft => ({ id: null, name, benefits: emptyBenefits(), hospitalIds: [], employees: 0, spouses: 0, children: 0, seniors: 0 });

/** Company request entry (team design): company, employees, benefits per class, review. Also edits an open request as a new revision. */
export function RequestForm({ existing }: { existing?: Rfq }) {
  const router = useRouter();
  const { user } = useAuth();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [title, setTitle] = useState(existing?.title ?? "تجديد التأمين الطبي للموظفين 2027");
  const [sector, setSector] = useState(existing?.sector ?? "");
  const [city, setCity] = useState(existing?.city ?? "الوسطى");
  const [policyStart, setPolicyStart] = useState(existing?.policyStart ?? "");
  const [deadline, setDeadline] = useState(existing?.deadline ?? "");
  const [classes, setClasses] = useState<ClassDraft[]>(
    existing
      ? existing.classes.map((c) => ({
          id: c.id, name: c.name, benefits: c.benefits, hospitalIds: c.hospitals.map((h) => h.id),
          employees: c.employees, spouses: c.spouses, children: c.children, seniors: c.seniors,
        }))
      : [blank("A"), blank("B")],
  );
  const [active, setActive] = useState(0);
  const [census, setCensus] = useState<CensusResult | null>(null);
  const [openIssue, setOpenIssue] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<Hospital[]>("/hospitals").then(setHospitals).catch((e) => setError(e.message));
  }, []);

  const isOpen = existing?.status === "OPEN";
  const revision = existing?.revision ?? 1;
  const total = classes.reduce((s, c) => s + members(c), 0);
  const cls = classes[Math.min(active, classes.length - 1)];
  const update = (i: number, patch: Partial<ClassDraft>) => setClasses((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setBenefit = (patch: Partial<Benefits>) => update(active, { benefits: { ...cls.benefits, ...patch } });

  const problems = useMemo(() => {
    const p: string[] = [];
    if (!title.trim()) p.push("اكتبوا عنوان الطلب");
    classes.forEach((c) => {
      if (!c.name.trim()) p.push("فيه فئة بدون اسم");
      if (members(c) === 0) p.push(`الفئة ${c.name}: ما فيها أعضاء`);
      if (c.hospitalIds.length === 0) p.push(`الفئة ${c.name}: اختاروا مستشفى واحد على الأقل`);
    });
    return p;
  }, [title, classes]);

  const step = !title.trim() ? 0 : total === 0 ? 1 : classes.some((c) => c.hospitalIds.length === 0) ? 2 : 3;

  async function onFile(file: File) {
    setError(null);
    setBusy(true);
    try {
      const res = await upload<CensusResult>("/client/census/check", file);
      setCensus(res);
      // Merge the uploaded census into classes by name, keeping benefits already entered.
      setClasses((cs) => {
        const byName = new Map(cs.map((c) => [c.name.trim().toLowerCase(), c]));
        const next = res.classes.map((u) => {
          const prev = byName.get(u.name.trim().toLowerCase());
          return { ...(prev ?? blank(u.name)), name: u.name, employees: u.employees, spouses: u.spouses, children: u.children, seniors: u.seniors };
        });
        // Classes the insurers already priced cannot disappear: keep them with zero members.
        const kept = cs.filter((c) => c.id != null && !next.some((n) => n.id === c.id));
        return [...next, ...kept];
      });
      setActive(0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر رفع الملف");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save(publish: boolean) {
    setError(null);
    if (publish && problems.length) {
      setReviewing(true);
      return;
    }
    setBusy(true);
    const body = {
      title, sector, city, policyStart: policyStart || null, deadline: deadline || null, notes: existing?.notes ?? null,
      classes: classes.map((c) => ({
        id: c.id, name: c.name, benefits: c.benefits, hospitalIds: c.hospitalIds,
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

  function review() {
    setReviewing(true);
    setTimeout(() => reviewRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  const statusChip = (
    <span className="rounded-full bg-mint px-3 py-1.5 text-[13px] font-semibold text-brand-dark">
      {existing ? (existing.status === "DRAFT" ? "مسودة" : "مفتوح للتسعير") : "مسودة"} · نسخة {revision}
    </span>
  );

  return (
    <Shell badge={statusChip}>
      <PageHeader
        title={existing ? (isOpen ? "تعديل الطلب" : existing.title) : "طلب تأمين طبي جديد"}
        sub={isOpen
          ? "أي تعديل هنا يطلّع نسخة جديدة من الطلب، وينبَّه كل شركات التأمين."
          : "عبّوا بيانات الموظفين والمنافع المطلوبة لكل فئة. بعد الاعتماد يوصل الطلب لشركات التأمين بنفس الصيغة."}
      />
      <Steps steps={["بيانات الشركة", "الموظفين", "المنافع المطلوبة", "مراجعة واعتماد"]} current={reviewing ? 3 : step} />
      {error && <Alert>{error}</Alert>}

      {/* 1. Company */}
      <Card>
        <SectionTitle n={1}>بيانات الشركة</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="اسم الشركة"><Input value={existing?.companyName ?? user?.companyName ?? ""} disabled /></Field>
          <Field label="القطاع"><Input value={sector} placeholder="مثال: مقاولات" onChange={(e) => setSector(e.target.value)} /></Field>
          <Field label="المنطقة">
            <Select value={city} onChange={(e) => setCity(e.target.value)}>
              {[city, ...REGIONS.filter((r) => r !== city)].filter(Boolean).map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="عنوان الطلب"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="بداية الوثيقة"><Input type="date" value={policyStart} onChange={(e) => setPolicyStart(e.target.value)} /></Field>
          <Field label="آخر موعد لاستقبال العروض"><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
        </div>
      </Card>

      {/* 2. Employees */}
      <Card className="flex flex-col gap-4">
        <SectionTitle
          n={2}
          aside={<button type="button" className="text-sm font-semibold text-brand hover:text-brand-dark" onClick={() => download("/client/census/template", "قالب_الأعضاء.xlsx").catch((e) => setError(e.message))}>تحميل قالب Excel</button>}
        >
          الموظفين
        </SectionTitle>

        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-mint-line bg-mint-soft p-5">
          <div className="flex items-center gap-3">
            {census ? <FileCheck2 size={28} className="text-brand" /> : <Upload size={28} className="text-brand" />}
            {census ? (
              <div>
                <div className="font-semibold" dir="ltr">{census.fileName}</div>
                <div className="text-[13px] text-muted">تم الرفع · {census.total} عضو · الأسماء ما تظهر لشركات التأمين</div>
                {census.issues.length > 0 && <div className="mt-0.5 text-[13px] font-semibold text-note-strong">{census.issues.length} ملاحظات تحتاج مراجعة قبل الاعتماد</div>}
              </div>
            ) : (
              <div>
                <div className="font-semibold">ارفعوا ملف الموظفين (Excel)</div>
                <div className="text-[13px] text-muted">الفئة، صلة القرابة، تاريخ الميلاد. المنصة تحسب الأعداد وتفحص الملف. أو عبّوا الجدول يدويًا.</div>
              </div>
            )}
          </div>
          <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>{census ? "استبدال الملف" : "رفع الملف"}</Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-[15px]">
            <thead>
              <tr className="bg-canvas text-ink-soft">
                <th className="px-3 py-2.5 text-right font-semibold">الفئة</th>
                {CENSUS.map((c) => <th key={c.key} className="px-3 py-2.5 font-semibold">{c.label}</th>)}
                <th className="px-3 py-2.5 font-semibold">الإجمالي</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="text-center">
              {classes.map((c, i) => (
                <tr key={i} className="border-b border-divider">
                  <td className="px-3 py-2 text-right">
                    <input className="w-32 rounded-md border border-transparent bg-transparent px-2 py-1 font-semibold hover:border-line-strong focus:border-brand focus:outline-none" value={c.name} onChange={(e) => update(i, { name: e.target.value })} />
                  </td>
                  {CENSUS.map((k) => (
                    <td key={k.key} className="px-2 py-2">
                      <input type="number" min={0} dir="ltr" className="w-20 rounded-md border border-line-strong px-2 py-1 text-center" value={c[k.key]} onChange={(e) => update(i, { [k.key]: Math.max(0, Number(e.target.value) || 0) })} />
                    </td>
                  ))}
                  <td className="px-3 py-2 font-semibold">{members(c)}</td>
                  <td>
                    {c.id == null && classes.length > 1 && (
                      <button title="حذف الفئة" className="rounded p-1 text-muted hover:bg-down-bg hover:text-down" onClick={() => { setClasses(classes.filter((_, j) => j !== i)); setActive(0); }}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-canvas font-bold">
                <td className="px-3 py-2.5 text-right">المجموع</td>
                {CENSUS.map((k) => <td key={k.key}>{classes.reduce((s, c) => s + c[k.key], 0)}</td>)}
                <td>{total}</td>
                <td />
              </tr>
            </tbody>
          </table>
          <button className="mt-2 flex items-center gap-1 text-sm font-semibold text-brand" onClick={() => { setClasses([...classes, blank(`فئة ${classes.length + 1}`)]); }}>
            <Plus size={16} /> إضافة فئة
          </button>
        </div>

        {census && census.issues.length > 0 && (
          <div className="flex flex-col gap-3 rounded-xl border border-note-line bg-note p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-note-text">
                <AlertTriangle size={20} className="text-note-strong" />
                فحص الملف: {census.issues.length} ملاحظات
              </div>
              <AiTag label="فحص تلقائي" />
            </div>
            {census.issues.map((iss) => (
              <div key={iss.key} className="rounded-[10px] border border-[#F3E2BD] bg-white px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{iss.titleAr}</div>
                    <div className="text-[13px] leading-relaxed text-muted">{iss.detailAr}</div>
                  </div>
                  <button className="whitespace-nowrap text-sm font-bold text-brand" onClick={() => setOpenIssue(openIssue === iss.key ? null : iss.key)}>
                    {openIssue === iss.key ? "إخفاء" : `عرض الصفوف (${iss.count})`}
                  </button>
                </div>
                {openIssue === iss.key && (
                  <div className="mt-2 text-[13px] text-ink-soft" dir="rtl">
                    صفوف الملف: <span dir="ltr">{iss.rows.slice(0, 40).join("، ")}{iss.rows.length > 40 ? " …" : ""}</span>
                  </div>
                )}
              </div>
            ))}
            <div className="text-[13px] text-note-text">صحّحوا الملاحظات في الملف وارفعوه مرة ثانية قبل الاعتماد، عشان كل شركات التأمين تسعّر على بيانات صحيحة.</div>
          </div>
        )}
      </Card>

      {/* 3. Benefits per class */}
      {cls && (
        <Card className="flex flex-col gap-5">
          <SectionTitle
            n={3}
            aside={
              <div role="tablist" className="flex flex-wrap gap-1.5 rounded-[10px] bg-canvas p-1">
                {classes.map((c, i) => (
                  <button key={i} type="button" onClick={() => setActive(i)}
                    className={cx("rounded-lg px-4 py-2", i === active ? "bg-white font-bold text-brand-dark shadow-sm" : "text-muted")}>
                    {c.name || "—"}
                  </button>
                ))}
              </div>
            }
          >
            المنافع المطلوبة لكل فئة
          </SectionTitle>

          <HospitalChips all={hospitals} selected={cls.hospitalIds} onChange={(ids) => update(active, { hospitalIds: ids })} />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="الغرفة">
              <Select value={cls.benefits.roomType ?? "SHARED"} onChange={(e) => setBenefit({ roomType: e.target.value as RoomType })}>
                {ROOMS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
            </Field>
            <NumField label="الأسنان · حد أدنى (ريال)" value={cls.benefits.dentalLimit} onChange={(v) => setBenefit({ dentalLimit: v })} />
            <NumField label="النظارات · حد أدنى (ريال)" value={cls.benefits.opticalLimit} onChange={(v) => setBenefit({ opticalLimit: v })} />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">الولادة</span>
              <div className="flex items-center gap-2">
                <label className={cx("flex items-center gap-1.5 rounded-lg border px-3 py-2.5 text-[15px]", cls.benefits.maternityLimit != null ? "border-brand bg-mint-soft" : "border-line-strong")}>
                  <input type="checkbox" className="accent-brand" checked={cls.benefits.maternityLimit != null}
                    onChange={(e) => setBenefit({ maternityLimit: e.target.checked ? 15000 : null })} />
                  مطلوبة
                </label>
                <Input type="number" min={0} dir="ltr" aria-label="حد الولادة" disabled={cls.benefits.maternityLimit == null}
                  value={cls.benefits.maternityLimit ?? ""} onChange={(e) => setBenefit({ maternityLimit: e.target.value === "" ? 0 : Number(e.target.value) })} />
              </div>
            </div>
            <Field label="نسبة التحمل · حد أقصى">
              <Select value={cls.benefits.opCopayPercent ?? 0} onChange={(e) => setBenefit({ opCopayPercent: Number(e.target.value) })}>
                <option value={0}>بدون تحمل (Nil)</option>
                <option value={10}>10%</option>
                <option value={20}>20%</option>
                <option value={30}>30%</option>
              </Select>
            </Field>
            <NumField label="سقف التحمل للزيارة (ريال)" value={cls.benefits.opCopayCap} onChange={(v) => setBenefit({ opCopayCap: v })} />
            <NumField label="الحد السنوي للعضو (ريال)" value={cls.benefits.annualLimit} onChange={(v) => setBenefit({ annualLimit: v })} />
            <NumField label="تحمل الأدوية · حد أقصى (%)" value={cls.benefits.pharmacyCopayPercent} onChange={(v) => setBenefit({ pharmacyCopayPercent: v })} />
          </div>
          <div className="flex flex-wrap gap-2">
            {([["chronicCovered", "الأمراض المزمنة"], ["preexistingCovered", "الأمراض السابقة"], ["worldwideEmergency", "الطوارئ خارج المملكة"]] as const).map(([k, label]) => (
              <label key={k} className={cx("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", cls.benefits[k] ? "border-brand bg-mint-soft" : "border-line-strong bg-white")}>
                <input type="checkbox" className="accent-brand" checked={!!cls.benefits[k]} onChange={(e) => setBenefit({ [k]: e.target.checked })} />
                {label}
              </label>
            ))}
            {classes.length > 1 && (
              <button className="mr-auto text-sm font-semibold text-brand" onClick={() => setClasses(classes.map((c) => ({ ...c, benefits: { ...cls.benefits }, hospitalIds: c.hospitalIds.length ? c.hospitalIds : [...cls.hospitalIds] })))}>
                نسخ منافع {cls.name} لكل الفئات
              </button>
            )}
          </div>
        </Card>
      )}

      <div className="flex items-start gap-3 rounded-xl border border-note-line bg-ask-bg px-5 py-4">
        <AlertTriangle size={22} className="mt-0.5 shrink-0 text-note-strong" />
        <div className="text-sm leading-7 text-note-text">
          <strong>بعد الاعتماد:</strong> أي تعديل على الموظفين أو المنافع يطلّع نسخة جديدة من الطلب، وينبَّه كل شركات التأمين. والعروض المبنية على نسخة قديمة تنعلّم في المقارنة.
        </div>
      </div>

      {/* 4. Review */}
      {reviewing && (
        <div ref={reviewRef}>
          <Card className="flex flex-col gap-4 border-brand">
            <SectionTitle n={4}>مراجعة واعتماد</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-4">
              <Mini label="إجمالي الأعضاء" value={total} />
              <Mini label="الفئات" value={classes.length} />
              <Mini label="مستشفيات مطلوبة" value={new Set(classes.flatMap((c) => c.hospitalIds)).size} />
              <Mini label="آخر موعد" value={deadline || "—"} />
            </div>
            {classes.map((c) => (
              <div key={c.name} className="rounded-lg border border-line px-4 py-3 text-sm">
                <b>{c.name}</b> · {members(c)} عضو · {ROOMS.find((r) => r.value === c.benefits.roomType)?.label ?? "—"} · أسنان {money(c.benefits.dentalLimit)} · نظارات {money(c.benefits.opticalLimit)} · ولادة {c.benefits.maternityLimit != null ? money(c.benefits.maternityLimit) : "غير مطلوبة"} · تحمل {c.benefits.opCopayPercent ?? 0}% · {c.hospitalIds.length} مستشفى
              </div>
            ))}
            {problems.length > 0 ? (
              <Alert>
                <div className="mb-1 font-bold">أكملوا هذي قبل الاعتماد:</div>
                <ul className="list-disc pr-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
              </Alert>
            ) : census && census.issues.length > 0 ? (
              <Alert tone="amber">فيه {census.issues.length} ملاحظات على ملف الموظفين ما انحلّت. تقدرون تعتمدون، بس الأفضل تصححونها أول.</Alert>
            ) : (
              <Alert tone="green">الطلب مكتمل وجاهز يوصل لكل شركات التأمين بنفس الصيغة.</Alert>
            )}
            <div className="flex justify-end">
              <Button disabled={busy || problems.length > 0} onClick={() => save(true)}>
                {isOpen ? `اعتماد نسخة ${revision + 1} وإبلاغ شركات التأمين` : "اعتماد وإرسال لكل شركات التأمين"}
              </Button>
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        {!isOpen && <Button variant="secondary" disabled={busy} onClick={() => save(false)} className="px-5 py-3">حفظ كمسودة</Button>}
        <Button disabled={busy} onClick={review} className="px-5 py-3">مراجعة واعتماد الطلب</Button>
      </div>
    </Shell>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <Field label={label}>
      <Input type="number" min={0} dir="ltr" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
    </Field>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-canvas px-4 py-3">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  );
}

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
