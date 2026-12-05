"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, FileClock } from "lucide-react";
import { api, put } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Button, Card, Field, Input, SectionTitle, Select, Spinner } from "@/components/ui";

const REGIONS = ["الرياض", "الوسطى", "الشرقية", "الغربية", "الشمالية", "الجنوبية", "مكة المكرمة", "المدينة المنورة", "الدمام", "جدة"];
const SECTORS = ["المقاولات والإنشاءات", "الصناعات الغذائية", "التجزئة", "التقنية", "الخدمات المالية", "الرعاية الصحية", "النقل والخدمات اللوجستية", "التعليم", "الضيافة", "أخرى"];

const ageText = (months: number) => {
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} سنة`, m && `${m} شهر`].filter(Boolean).join(" و") || "أقل من شهر";
};

/** Company profile: entered once, reused by every request. */
export default function ProfilePage() {
  const { ready } = useRequireRole(["CLIENT"]);
  const [p, setP] = useState<Profile | null>(null);
  const [form, setForm] = useState({ name: "", crNumber: "", sector: "", city: "", foundedOn: "" });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    api<Profile>("/client/profile").then((x) => {
      setP(x);
      setForm({ name: x.name, crNumber: x.crNumber ?? "", sector: x.sector ?? "", city: x.city ?? "", foundedOn: x.foundedOn ?? "" });
    }).catch((e) => setError(e.message));
  }, [ready]);

  const set = (k: keyof typeof form, v: string) => { setForm({ ...form, [k]: v }); setSaved(false); };
  const missing = !form.name.trim() || !/^\d{10}$/.test(form.crNumber) || !form.sector || !form.city || !form.foundedOn;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      setP(await put<Profile>("/client/profile", { ...form, foundedOn: form.foundedOn || null }));
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!p) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;

  return (
    <Shell ready={ready}>
      <PageHeader title="ملف الشركة" sub="تُعبّأ مرة واحدة، وتُضاف تلقائيًا إلى كل طلب جديد." />
      {error && <Alert>{error}</Alert>}
      {saved && <Alert tone="green">تم حفظ بيانات الشركة.</Alert>}

      <Card>
        <SectionTitle>بيانات الشركة</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="اسم الشركة *"><Input value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="رقم السجل التجاري *" hint="10 أرقام">
            <Input dir="ltr" inputMode="numeric" maxLength={10} value={form.crNumber} onChange={(e) => set("crNumber", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="تاريخ التأسيس *"><Input type="date" value={form.foundedOn} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("foundedOn", e.target.value)} /></Field>
          <Field label="القطاع *">
            <Select value={form.sector} onChange={(e) => set("sector", e.target.value)}>
              <option value="">اختاروا القطاع</option>
              {[...new Set([form.sector, ...SECTORS])].filter(Boolean).map((s) => <option key={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="المنطقة *">
            <Select value={form.city} onChange={(e) => set("city", e.target.value)}>
              <option value="">اختاروا المنطقة</option>
              {[...new Set([form.city, ...REGIONS])].filter(Boolean).map((s) => <option key={s}>{s}</option>)}
            </Select>
          </Field>
        </div>
        <div className="mt-5 flex justify-end">
          <Button disabled={busy || missing} onClick={save}>حفظ البيانات</Button>
        </div>
      </Card>

      {p.foundedOn && (
        <Card className="flex items-start gap-4">
          {p.exemptFromThirtyMonths ? <CheckCircle2 size={28} className="shrink-0 text-brand" /> : <FileClock size={28} className="shrink-0 text-brand" />}
          <div className="leading-7">
            <div className="text-lg font-bold">عمر الشركة: {ageText(p.ageMonths)} (تأسست {date(p.foundedOn)})</div>
            {p.exemptFromThirtyMonths ? (
              <div className="text-ink-soft">
                عمر الشركة أقل من سنتين ونصف، لذا فهي <b>معفاة من شرط الثلاثين شهرًا</b>، وتُرفق المطالبات من تاريخ التأسيس حتى اليوم
                (<b>{p.requiredClaimsMonths} شهر</b> تقريبًا).
              </div>
            ) : (
              <div className="text-ink-soft">
                عمر الشركة أكثر من سنتين ونصف، لذا يجب إرفاق <b>تقرير مطالبات يغطي آخر 30 شهرًا</b> مع كل طلب.
              </div>
            )}
          </div>
        </Card>
      )}
    </Shell>
  );
}
