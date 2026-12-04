"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, FileUp, Send, Sparkles } from "lucide-react";
import { api, ApiError, post, upload } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, money, roomLabels } from "@/lib/format";
import type { Benefits, Hospital, PriceSuggestion, Quote, Rfq, RfqClass } from "@/lib/types";
import { BenefitEditor } from "@/components/BenefitEditor";
import { HospitalChips } from "@/components/HospitalChips";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { AiTag, Alert, Badge, Button, Card, Field, Input, SectionTitle, Spinner, cx } from "@/components/ui";

type RateKey = "rateEmployee" | "rateSpouse" | "rateChild" | "rateSenior";
const rateRows: { key: RateKey; count: "employees" | "spouses" | "children" | "seniors"; label: string }[] = [
  { key: "rateEmployee", count: "employees", label: "موظف" },
  { key: "rateSpouse", count: "spouses", label: "زوج/زوجة" },
  { key: "rateChild", count: "children", label: "أطفال" },
  { key: "rateSenior", count: "seniors", label: "أب/أم" },
];

interface ClassDraft {
  rfqClassId: number;
  insurerClassName: string;
  networkName: string;
  benefits: Benefits;
  hospitalIds: number[];
  rateEmployee: number | null;
  rateSpouse: number | null;
  rateChild: number | null;
  rateSenior: number | null;
}

type Extracted = { classes?: Partial<ClassDraft & { hospitalNames: string[] }>[]; exclusions?: string };

/** Insurer portal (team design): the client's request in one format, the insurer's own classes and networks mapped onto it. */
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
  const [pdfName, setPdfName] = useState<string | null>(null);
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
            ? { rfqClassId: c.id, insurerClassName: qc.insurerClassName ?? "", networkName: qc.networkName ?? "", benefits: qc.benefits,
                hospitalIds: qc.hospitals.map((h) => h.id), rateEmployee: qc.rateEmployee, rateSpouse: qc.rateSpouse, rateChild: qc.rateChild, rateSenior: qc.rateSenior }
            : { rfqClassId: c.id, insurerClassName: "", networkName: "", benefits: { ...c.benefits }, hospitalIds: c.hospitals.map((h) => h.id),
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
  const premium = (c: RfqClass, x: ClassDraft) => rateRows.reduce((s, r) => s + (x[r.key] ?? 0) * c[r.count], 0);
  const total = rfq.classes.reduce((s, c, i) => s + (drafts[i] ? premium(c, drafts[i]) : 0), 0);
  const editable = rfq.status === "OPEN";
  const sum = (k: (typeof rateRows)[number]["count"]) => rfq.classes.reduce((s, c) => s + c[k], 0);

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
      const res = await upload<Extracted>("/insurer/extract", file);
      setPdfName(file.name);
      if (res.classes?.length) {
        setDrafts(drafts.map((x, i) => {
          const c = res.classes!.find((y) => y.rfqClassId === x.rfqClassId) ?? res.classes![i];
          if (!c) return x;
          const byName = (c.hospitalNames ?? [])
            .map((n) => hospitals.find((h) => h.nameEn.toLowerCase().includes(n.toLowerCase()) || h.nameAr.includes(n))?.id)
            .filter((v): v is number => !!v);
          return { ...x, ...c, rfqClassId: x.rfqClassId, benefits: { ...x.benefits, ...(c.benefits ?? {}) }, hospitalIds: byName.length ? byName : x.hospitalIds };
        }));
      }
      if (res.exclusions) setExclusions(res.exclusions);
      setInfo("تم استخراج بيانات العرض من الملف. راجعوها قبل الإرسال.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit() {
    setError(null);
    const missing = rfq!.classes.find((c, i) => rateRows.every((r) => c[r.count] === 0 || !drafts[i][r.key]));
    if (missing) {
      setError(`دخّلوا الأسعار لفئة ${missing.name}`);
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

  const required = cls?.hospitals.map((h) => h.id) ?? [];
  const matched = d ? required.filter((h) => d.hospitalIds.includes(h)).length : 0;

  return (
    <Shell ready={ready} badge={<span className="rounded-full bg-mint px-3 py-1.5 text-[13px] font-semibold text-brand-dark">نسخة الطلب {rfq.revision}</span>}>
      <PageHeader
        eyebrow={<span dir="ltr">{rfq.reference}</span>}
        title={`طلب تسعير: ${rfq.companyName}`}
        sub={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={rfq.status} />{rfq.sector || "—"} · {rfq.city || "—"} · {rfq.totalMembers} عضو · آخر موعد {date(rfq.deadline)}{existing && <Badge tone="green">قدّمتم عرض</Badge>}</span>}
      />

      {existing?.stale && (
        <div className="flex items-start gap-3 rounded-xl border border-note-line bg-ask-bg px-5 py-4 text-note-text">
          <AlertTriangle size={22} className="mt-0.5 shrink-0 text-note-strong" />
          <div className="leading-7">
            <strong>الشركة حدّثت طلبها إلى نسخة {existing.currentRevision}.</strong>{" "}
            عرضكم الحالي مبني على نسخة {existing.rfqRevision}
            {existing.membersAtSubmit > 0 && <> ({existing.membersAtSubmit} عضو)</>}، والطلب الآن {existing.currentMembers} عضو.
            حدّثوا الأسعار وأعيدوا الإرسال عشان ما ينعلّم عرضكم كقديم في مقارنة العميل.
          </div>
        </div>
      )}
      {existing?.negotiationRequested && (
        <div className="flex items-start gap-3 rounded-xl border border-[#A9BEF5] bg-[#F5F8FF] px-5 py-4 text-up">
          <span className="rounded-md bg-ai px-2 py-0.5 text-xs font-bold text-white">طلب مفاوضة</span>
          <div className="leading-7"><strong>{rfq.companyName} طلبت مفاوضة على عرضكم:</strong> {existing.negotiationNote} · حدّثوا العرض وأعيدوا الإرسال للرد.</div>
        </div>
      )}
      {rfq.notes && <Alert tone="blue">ملاحظة العميل: {rfq.notes}</Alert>}

      {/* Client stats, aggregated (no names) */}
      <Card>
        <SectionTitle aside={<span className="text-[13px] text-muted">بيانات مجمّعة · بدون أسماء</span>}>بيانات العميل</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-5">
          <Mini label="إجمالي الأعضاء" value={rfq.totalMembers} strong />
          {rateRows.map((r) => <Mini key={r.key} label={r.label} value={sum(r.count)} />)}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">فئة العميل</th>{rateRows.map((r) => <th key={r.key} className="px-3 py-2">{r.label}</th>)}<th className="px-3 py-2">الغرفة</th><th className="px-3 py-2">المستشفيات</th></tr></thead>
            <tbody className="text-center">
              {rfq.classes.map((c) => (
                <tr key={c.id} className="border-b border-divider">
                  <td className="px-3 py-2 text-right font-semibold">{c.name}</td>
                  {rateRows.map((r) => <td key={r.key} className="px-3 py-2">{c[r.count]}</td>)}
                  <td className="px-3 py-2">{roomLabels[c.benefits.roomType ?? "SHARED"]}</td>
                  <td className="px-3 py-2">{c.hospitals.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Upload offer PDF / smart price */}
      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-mint-line bg-mint-soft p-5">
          <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && extract(e.target.files[0])} />
          <div className="flex items-center gap-3">
            <FileUp size={28} className="text-brand" />
            <div>
              <div className="font-semibold">{pdfName ? <span dir="ltr">{pdfName}</span> : "ارفعوا ملف عرضكم (PDF) ونعبّي الحقول عنكم"}</div>
              <div className="text-[13px] text-muted">{pdfName ? "تم الاستخراج · راجعوا الفئات تحت" : "أو عبّوها يدويًا. الحقول معبّأة مسبقًا بطلب العميل."}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}><FileUp size={16} /> {pdfName ? "استبدال الملف" : "رفع ملف العرض"}</Button>
            <Button variant="dark" disabled={busy} onClick={suggest}><Sparkles size={16} /> اقتراح أسعار ذكي</Button>
          </div>
        </div>
      )}
      {info && <Alert tone="green">{info}</Alert>}
      {suggestion && <Alert tone="blue"><b>{suggestion.source === "MODEL" ? "نموذج الاكتتاب الذكي" : "تقدير مبدئي"}:</b> {suggestion.explanationAr}</Alert>}

      {/* Your classes & networks */}
      {cls && d && (
        <Card className="flex flex-col gap-6">
          <SectionTitle
            aside={
              <div role="tablist" className="flex flex-wrap gap-1.5 rounded-[10px] bg-canvas p-1">
                {rfq.classes.map((c, i) => (
                  <button key={c.id} onClick={() => setActive(i)} className={cx("rounded-lg px-4 py-2", i === active ? "bg-white font-bold text-brand-dark shadow-sm" : "text-muted")}>
                    {c.name} · {c.totalMembers}
                  </button>
                ))}
              </div>
            }
          >
            فئاتكم وشبكاتكم
          </SectionTitle>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="اسم الفئة عندكم" hint={`تقابل فئة ${cls.name} في طلب العميل`}>
              <Input dir="ltr" value={d.insurerClassName} placeholder="e.g. Gold" disabled={!editable} onChange={(e) => update({ insurerClassName: e.target.value })} />
            </Field>
            <Field label="اسم الشبكة عندكم" hint="للمرجع فقط. المقارنة على المستشفيات بالاسم.">
              <Input dir="ltr" value={d.networkName} placeholder="e.g. NW5" disabled={!editable} onChange={(e) => update({ networkName: e.target.value })} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">مطابقة المستشفيات</span>
              <div className={cx("flex items-center gap-2 rounded-lg px-3 py-2.5 font-bold", matched === required.length ? "bg-ok-bg text-ok" : "bg-down-bg text-down")}>
                <AiTag label="تلقائي" /> {matched} من {required.length} مستشفى مطلوب
              </div>
            </div>
          </div>

          <HospitalChips
            all={hospitals}
            selected={d.hospitalIds}
            required={required}
            onChange={(ids) => editable && update({ hospitalIds: ids })}
            title="المستشفيات في شبكتكم (من القائمة الموحدة)"
            hint="المستشفيات المطلوبة معلّمة بالأخضر. أي مستشفى مطلوب مو في شبكتكم يظهر للعميل بالأحمر."
          />

          <section>
            <h3 className="mb-3 text-[15px] font-bold">الأسعار السنوية للشخص (ريال، بدون ضريبة)</h3>
            <div className="grid gap-4 sm:grid-cols-4">
              {rateRows.map((r) => {
                const n = cls[r.count];
                return (
                  <Field key={r.key} label={`${r.label} · ${n}`} hint={n > 0 && !d[r.key] ? "فاضي = غير مغطى (يظهر للعميل كنقص)" : undefined}>
                    <Input type="number" min={0} dir="ltr" disabled={!editable || n === 0} value={d[r.key] ?? ""}
                      onChange={(e) => update({ [r.key]: e.target.value === "" ? null : Number(e.target.value) })} />
                  </Field>
                );
              })}
            </div>
            <div className="mt-3 text-sm text-muted">قسط الفئة: <b className="text-ink">{money(premium(cls, d))} ريال</b></div>
          </section>

          <section>
            <h3 className="mb-1 text-[15px] font-bold">المنافع في عرضكم</h3>
            <p className="mb-3 text-[13px] text-muted">معبّأة بطلب العميل. أي قيمة أقل من المطلوب تظهر للعميل بالأحمر.</p>
            <BenefitEditor value={d.benefits} reference={cls.benefits} onChange={(b) => editable && update({ benefits: b })} />
          </section>
        </Card>
      )}

      <Card className="grid gap-4 md:grid-cols-3">
        <Field label="الاستثناءات (إن وجدت)"><Input value={exclusions} onChange={(e) => setExclusions(e.target.value)} disabled={!editable} /></Field>
        <Field label="ملاحظات للعميل"><Input value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!editable} /></Field>
        <Field label="صلاحية العرض (يوم)"><Input type="number" min={1} dir="ltr" value={validity} onChange={(e) => setValidity(Number(e.target.value))} disabled={!editable} /></Field>
      </Card>

      {error && <Alert>{error}</Alert>}
      <div className="no-print sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-line bg-white px-5 py-4 shadow-lg">
        <div className="text-sm">
          الإجمالي: <b className="text-lg">{money(total)} ريال</b>
          <span className="mr-2 text-muted">+ ضريبة 15% = {money(Math.round(total * 1.15))}</span>
          <div className="text-[13px] text-muted">العرض بيُسجَّل على نسخة الطلب {rfq.revision} ({rfq.totalMembers} عضو)</div>
        </div>
        {editable ? (
          <Button disabled={busy} onClick={submit} className="px-5 py-3"><Send size={16} /> {existing ? "تحديث العرض" : "إرسال العرض"}</Button>
        ) : (
          <Badge>الطلب مغلق</Badge>
        )}
      </div>
    </Shell>
  );
}

function Mini({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cx("rounded-lg px-4 py-3", strong ? "bg-brand text-white" : "bg-canvas")}>
      <div className={cx("text-[13px]", strong ? "text-white/80" : "text-muted")}>{label}</div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}
