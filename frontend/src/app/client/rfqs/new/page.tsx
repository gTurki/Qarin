"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Send, Trash2 } from "lucide-react";
import { api, post } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { emptyBenefits } from "@/lib/format";
import type { Benefits, Hospital, Rfq } from "@/lib/types";
import { BenefitEditor } from "@/components/BenefitEditor";
import { HospitalPicker } from "@/components/HospitalPicker";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Button, Card, Field, Input, cx } from "@/components/ui";

interface ClassDraft {
  name: string;
  benefits: Benefits;
  hospitalIds: number[];
  employees: number;
  spouses: number;
  children: number;
  seniors: number;
}

const newClass = (name: string): ClassDraft => ({ name, benefits: emptyBenefits(), hospitalIds: [], employees: 0, spouses: 0, children: 0, seniors: 0 });
const census: { key: "employees" | "spouses" | "children" | "seniors"; label: string }[] = [
  { key: "employees", label: "موظفون" },
  { key: "spouses", label: "أزواج/زوجات" },
  { key: "children", label: "أبناء" },
  { key: "seniors", label: "كبار السن (+65)" },
];

export default function NewRfq() {
  const { ready } = useRequireRole(["CLIENT", "BROKER"]);
  const router = useRouter();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [title, setTitle] = useState("تجديد التأمين الطبي للموظفين");
  const [policyStart, setPolicyStart] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [classes, setClasses] = useState<ClassDraft[]>([newClass("الإدارة (A)"), newClass("الموظفون (B)")]);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Hospital[]>("/hospitals").then(setHospitals).catch((e) => setError(e.message));
  }, []);

  const update = (i: number, patch: Partial<ClassDraft>) => setClasses(classes.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const c = classes[active];
  const totalMembers = classes.reduce((s, x) => s + x.employees + x.spouses + x.children + x.seniors, 0);
  const uniqueHospitals = new Set(classes.flatMap((x) => x.hospitalIds)).size;

  async function submit(publish: boolean) {
    setError(null);
    const bad = classes.find((x) => x.hospitalIds.length === 0 || x.employees + x.spouses + x.children + x.seniors === 0);
    if (bad) {
      setError(`أكمل الفئة "${bad.name}": اختر مستشفى واحداً على الأقل وأدخل عدد الأعضاء.`);
      return;
    }
    setBusy(true);
    try {
      const rfq = await post<Rfq>(`/client/rfqs?publish=${publish}`, {
        title, notes, policyStart: policyStart || null, deadline: deadline || null, classes,
      });
      router.push(`/client/rfqs/${rfq.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Shell ready={ready}>
      <PageHeader title="طلب عروض جديد" sub="حدد المنافع والمستشفيات مرة واحدة. كل شركات التأمين تسعّر على نفس الطلب بالضبط." />

      <Card className="mb-6 grid gap-4 md:grid-cols-4">
        <div className="md:col-span-2"><Field label="عنوان الطلب"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field></div>
        <Field label="بداية الوثيقة"><Input type="date" value={policyStart} onChange={(e) => setPolicyStart(e.target.value)} /></Field>
        <Field label="آخر موعد لاستلام العروض"><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
        <div className="md:col-span-4"><Field label="ملاحظات لشركات التأمين (اختياري)"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field></div>
      </Card>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {classes.map((x, i) => (
          <button
            key={i}
            onClick={() => setActive(i)}
            className={cx("rounded-xl px-4 py-2 text-sm font-semibold", i === active ? "bg-ink text-white" : "bg-white text-ink border border-slate-200")}
          >
            {x.name || `فئة ${i + 1}`}
            <span className="mr-2 text-xs opacity-70">{x.hospitalIds.length} مستشفى</span>
          </button>
        ))}
        {classes.length < 6 && (
          <Button variant="ghost" onClick={() => { setClasses([...classes, newClass(`فئة ${classes.length + 1}`)]); setActive(classes.length); }}>
            <Plus size={16} /> إضافة فئة
          </Button>
        )}
      </div>

      {c && (
        <Card className="space-y-8">
          <div className="flex items-end gap-3">
            <div className="flex-1"><Field label="اسم الفئة"><Input value={c.name} onChange={(e) => update(active, { name: e.target.value })} /></Field></div>
            {classes.length > 1 && (
              <Button variant="secondary" onClick={() => { setClasses(classes.filter((_, j) => j !== active)); setActive(0); }}>
                <Trash2 size={16} /> حذف الفئة
              </Button>
            )}
          </div>

          <section>
            <h3 className="mb-3 font-bold text-ink">1. المنافع المطلوبة</h3>
            <BenefitEditor value={c.benefits} onChange={(b) => update(active, { benefits: b })} />
          </section>

          <section>
            <h3 className="mb-1 font-bold text-ink">2. المستشفيات المطلوبة</h3>
            <p className="mb-3 text-sm text-slate-500">من القائمة الموحّدة. شركات التأمين تسعّر على هذه المستشفيات بالاسم، لا على اسم الشبكة.</p>
            <HospitalPicker all={hospitals} selected={c.hospitalIds} onChange={(ids) => update(active, { hospitalIds: ids })} />
          </section>

          <section>
            <h3 className="mb-3 font-bold text-ink">3. بيانات الأعضاء</h3>
            <div className="grid gap-4 sm:grid-cols-4">
              {census.map(({ key, label }) => (
                <Field key={key} label={label}>
                  <Input type="number" min={0} dir="ltr" value={c[key]} onChange={(e) => update(active, { [key]: Math.max(0, Number(e.target.value)) })} />
                </Field>
              ))}
            </div>
          </section>
        </Card>
      )}

      <div className="no-print sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
        <div className="text-sm text-slate-600">
          {classes.length} فئات · {uniqueHospitals} مستشفى · <b className="text-ink">{totalMembers} عضو</b>
        </div>
        {error && <div className="w-full"><Alert>{error}</Alert></div>}
        <div className="flex gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => submit(false)}>حفظ كمسودة</Button>
          <Button disabled={busy} onClick={() => submit(true)}><Send size={16} /> إرسال لكل شركات التأمين</Button>
        </div>
      </div>
    </Shell>
  );
}
