"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { FileUp, Send, Sparkles } from "lucide-react";
import { api, ApiError, post } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, money } from "@/lib/format";
import type { Benefits, Hospital, PriceSuggestion, Quote, Rfq, RfqClass } from "@/lib/types";
import { BenefitEditor } from "@/components/BenefitEditor";
import { HospitalPicker } from "@/components/HospitalPicker";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Badge, Button, Card, Field, Input, Spinner, cx } from "@/components/ui";

type RateKey = "rateEmployee" | "rateSpouse" | "rateChild" | "rateSenior";
const rateRows: { key: RateKey; count: keyof RfqClass; label: string }[] = [
  { key: "rateEmployee", count: "employees", label: "موظف" },
  { key: "rateSpouse", count: "spouses", label: "زوج/زوجة" },
  { key: "rateChild", count: "children", label: "ابن/ابنة" },
  { key: "rateSenior", count: "seniors", label: "كبار السن (+65)" },
];

interface ClassDraft {
  rfqClassId: number;
  networkName: string;
  benefits: Benefits;
  hospitalIds: number[];
  rateEmployee: number | null;
  rateSpouse: number | null;
  rateChild: number | null;
  rateSenior: number | null;
}

export default function PriceRfq() {
  const { id } = useParams<{ id: string }>();
  const { ready } = useRequireRole(["INSURER"]);
  const router = useRouter();
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [drafts, setDrafts] = useState<ClassDraft[]>([]);
  const [active, setActive] = useState(0);
  const [exclusions, setExclusions] = useState("");
  const [notes, setNotes] = useState("");
  const [validity, setValidity] = useState(30);
  const [existing, setExisting] = useState<Quote | null>(null);
  const [suggestion, setSuggestion] = useState<PriceSuggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ready) return;
    Promise.all([
      api<Rfq>(`/insurer/rfqs/${id}`),
      api<Hospital[]>("/hospitals"),
      api<Quote>(`/insurer/rfqs/${id}/quote`).catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
    ])
      .then(([r, hs, q]) => {
        setRfq(r);
        setHospitals(hs);
        setExisting(q);
        setDrafts(r.classes.map((c) => {
          const qc = q?.classes.find((x) => x.rfqClassId === c.id);
          return qc
            ? { rfqClassId: c.id, networkName: qc.networkName ?? "", benefits: qc.benefits, hospitalIds: qc.hospitals.map((h) => h.id),
                rateEmployee: qc.rateEmployee, rateSpouse: qc.rateSpouse, rateChild: qc.rateChild, rateSenior: qc.rateSenior }
            : { rfqClassId: c.id, networkName: "", benefits: { ...c.benefits }, hospitalIds: c.hospitals.map((h) => h.id),
                rateEmployee: null, rateSpouse: null, rateChild: null, rateSenior: null };
        }));
        if (q) {
          setExclusions(q.exclusions ?? "");
          setNotes(q.notes ?? "");
          setValidity(q.validityDays ?? 30);
        }
      })
      .catch((e) => setError(e.message));
  }, [ready, id]);

  if (!rfq) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;

  const cls = rfq.classes[active];
  const d = drafts[active];
  const update = (patch: Partial<ClassDraft>) => setDrafts(drafts.map((x, i) => (i === active ? { ...x, ...patch } : x)));
  const premium = (c: RfqClass, x: ClassDraft) => rateRows.reduce((s, r) => s + (x[r.key] ?? 0) * (c[r.count] as number), 0);
  const total = rfq.classes.reduce((s, c, i) => s + (drafts[i] ? premium(c, drafts[i]) : 0), 0);
  const editable = rfq.status === "OPEN";

  async function suggest() {
    setBusy(true);
    try {
      const s = await api<PriceSuggestion>(`/insurer/rfqs/${id}/price-suggestion`);
      setSuggestion(s);
      setDrafts(drafts.map((x) => {
        const c = s.classes.find((y) => y.rfqClassId === x.rfqClassId);
        return c ? { ...x, rateEmployee: c.rateEmployee, rateSpouse: c.rateSpouse, rateChild: c.rateChild, rateSenior: c.rateSenior } : x;
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function extract(file: File) {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api<{ classes?: Partial<ClassDraft & { hospitalNames: string[] }>[]; exclusions?: string }>("/insurer/extract", { method: "POST", body: form });
      if (res.classes?.length) {
        setDrafts(drafts.map((x, i) => {
          const c = res.classes!.find((y) => y.rfqClassId === x.rfqClassId) ?? res.classes![i];
          if (!c) return x;
          const byName = (c.hospitalNames ?? []).map((n) => hospitals.find((h) => h.nameEn.toLowerCase().includes(n.toLowerCase()) || h.nameAr.includes(n))?.id).filter((v): v is number => !!v);
          return { ...x, ...c, rfqClassId: x.rfqClassId, benefits: { ...x.benefits, ...(c.benefits ?? {}) }, hospitalIds: byName.length ? byName : x.hospitalIds };
        }));
      }
      if (res.exclusions) setExclusions(res.exclusions);
      setInfo("تم استخراج بيانات العرض من الملف. راجعها قبل الإرسال.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setError(null);
    const missing = rfq!.classes.find((c, i) => rateRows.every((r) => (c[r.count] as number) === 0 || !drafts[i][r.key]));
    if (missing) {
      setError(`أدخل الأسعار للفئة ${missing.name}`);
      return;
    }
    setBusy(true);
    try {
      await post<Quote>(`/insurer/rfqs/${id}/quote`, { validityDays: validity, exclusions, notes, classes: drafts });
      router.push("/insurer/quotes");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const missingHospitals = cls ? cls.hospitals.filter((h) => !d?.hospitalIds.includes(h.id)) : [];

  return (
    <Shell ready={ready}>
      <PageHeader
        title={rfq.title}
        sub={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={rfq.status} />{rfq.companyName} · {rfq.sector} · {rfq.totalMembers} عضو · آخر موعد {date(rfq.deadline)}{existing && <Badge tone="green">لديك عرض مقدّم</Badge>}</span>}
        actions={editable && (
          <>
            <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && extract(e.target.files[0])} />
            <Button variant="secondary" disabled={busy} onClick={() => fileRef.current?.click()}><FileUp size={16} /> استخراج من ملف PDF</Button>
            <Button variant="dark" disabled={busy} onClick={suggest}><Sparkles size={16} /> اقتراح أسعار ذكي</Button>
          </>
        )}
      />
      {rfq.notes && <div className="mb-4"><Alert tone="blue">ملاحظة العميل: {rfq.notes}</Alert></div>}
      {info && <div className="mb-4"><Alert tone="green">{info}</Alert></div>}
      {suggestion && (
        <div className="mb-4"><Alert tone="amber"><b>{suggestion.source === "MODEL" ? "نموذج الاكتتاب الذكي" : "تقدير مبدئي"}:</b> {suggestion.explanationAr}</Alert></div>
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        {rfq.classes.map((c, i) => (
          <button key={c.id} onClick={() => setActive(i)} className={cx("rounded-xl px-4 py-2 text-sm font-semibold", i === active ? "bg-ink text-white" : "border border-slate-200 bg-white text-ink")}>
            {c.name} <span className="text-xs opacity-70">({c.totalMembers})</span>
          </button>
        ))}
      </div>

      {cls && d && (
        <Card className="space-y-8">
          <Field label="اسم الشبكة لديكم (للمرجع فقط)" hint="المقارنة تتم على المستشفيات بالاسم، لا على اسم الشبكة.">
            <Input dir="ltr" className="max-w-xs" value={d.networkName} placeholder="e.g. NW5" onChange={(e) => update({ networkName: e.target.value })} disabled={!editable} />
          </Field>

          <section>
            <h3 className="mb-3 font-bold text-ink">الأسعار السنوية للعضو (ريال، قبل الضريبة)</h3>
            <div className="grid gap-4 sm:grid-cols-4">
              {rateRows.map((r) => {
                const n = cls[r.count] as number;
                return (
                  <Field key={r.key} label={`${r.label} · ${n} عضو`} hint={n > 0 && !d[r.key] ? "اتركه فارغاً لعدم التغطية (سيظهر للعميل كنقص)" : undefined}>
                    <Input type="number" min={0} dir="ltr" disabled={!editable || n === 0} value={d[r.key] ?? ""}
                      onChange={(e) => update({ [r.key]: e.target.value === "" ? null : Number(e.target.value) })} />
                  </Field>
                );
              })}
            </div>
            <div className="mt-3 text-sm text-slate-600">قسط الفئة: <b className="text-ink">{money(premium(cls, d))} ريال</b></div>
          </section>

          <section>
            <h3 className="mb-1 font-bold text-ink">المستشفيات</h3>
            <p className="mb-3 text-sm text-slate-500">المستشفيات المطلوبة محددة مسبقاً. إلغاء أي منها يظهر للعميل باللون الأحمر.</p>
            {missingHospitals.length > 0 && (
              <div className="mb-3"><Alert>غير مشمول في عرضك: {missingHospitals.map((h) => h.nameAr).join("، ")}</Alert></div>
            )}
            <HospitalPicker all={hospitals} selected={d.hospitalIds} required={cls.hospitals.map((h) => h.id)} onChange={(ids) => editable && update({ hospitalIds: ids })} />
          </section>

          <section>
            <h3 className="mb-1 font-bold text-ink">المنافع المعروضة</h3>
            <p className="mb-3 text-sm text-slate-500">معبّأة بالمطلوب. أي قيمة أقل من المطلوب تظهر بالأحمر.</p>
            <BenefitEditor value={d.benefits} reference={cls.benefits} onChange={(b) => editable && update({ benefits: b })} />
          </section>
        </Card>
      )}

      <Card className="mt-6 grid gap-4 md:grid-cols-3">
        <Field label="الاستثناءات (إن وجدت)"><Input value={exclusions} onChange={(e) => setExclusions(e.target.value)} disabled={!editable} /></Field>
        <Field label="ملاحظات للعميل"><Input value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!editable} /></Field>
        <Field label="صلاحية العرض (يوم)"><Input type="number" min={1} dir="ltr" value={validity} onChange={(e) => setValidity(Number(e.target.value))} disabled={!editable} /></Field>
      </Card>

      <div className="no-print sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
        <div className="text-sm">
          إجمالي القسط: <b className="text-lg text-ink">{money(total)} ريال</b>
          <span className="mr-2 text-slate-500">+ ضريبة 15% = {money(total * 1.15)}</span>
        </div>
        {error && <div className="w-full"><Alert>{error}</Alert></div>}
        {editable ? (
          <Button disabled={busy} onClick={submit}><Send size={16} /> {existing ? "تحديث العرض" : "إرسال العرض"}</Button>
        ) : (
          <Badge>الطلب مغلق</Badge>
        )}
      </div>
    </Shell>
  );
}
