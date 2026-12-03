"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { Alert, Button, Card, Field, Input } from "@/components/ui";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ fullName: "", email: "", password: "", companyName: "", crNumber: "", sector: "", city: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(form);
      router.push("/client");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <Logo />
      <Card className="mt-8">
        <h1 className="text-2xl font-bold text-ink">سجّل شركتك</h1>
        <p className="mt-1 text-sm text-slate-500">حساب صاحب العمل لطلب عروض التأمين الصحي. حسابات شركات التأمين تُفعّل من إدارة المنصة.</p>
        <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="اسم الشركة"><Input required value={form.companyName} onChange={set("companyName")} /></Field>
          <Field label="رقم السجل التجاري"><Input dir="ltr" value={form.crNumber} onChange={set("crNumber")} /></Field>
          <Field label="القطاع"><Input value={form.sector} onChange={set("sector")} /></Field>
          <Field label="المدينة"><Input value={form.city} onChange={set("city")} /></Field>
          <Field label="الاسم الكامل"><Input required value={form.fullName} onChange={set("fullName")} /></Field>
          <Field label="البريد الإلكتروني"><Input type="email" dir="ltr" required value={form.email} onChange={set("email")} /></Field>
          <Field label="كلمة المرور" hint="8 أحرف على الأقل"><Input type="password" dir="ltr" minLength={8} required value={form.password} onChange={set("password")} /></Field>
          <div className="sm:col-span-2 space-y-3">
            {error && <Alert>{error}</Alert>}
            <Button type="submit" disabled={busy} className="w-full py-3">إنشاء الحساب</Button>
            <p className="text-sm text-slate-500">لديك حساب؟ <Link href="/login" className="font-semibold text-brand">تسجيل الدخول</Link></p>
          </div>
        </form>
      </Card>
    </div>
  );
}
