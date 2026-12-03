"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Landmark, ShieldCheck, UserCog } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/format";
import { Logo } from "@/components/Logo";
import { Alert, Button, Field, Input } from "@/components/ui";

const DEMO_PASSWORD = "Qarin@2026";
const demo = [
  { email: "client@qarin.sa", label: "صاحب عمل", sub: "شركة مسار للمقاولات", icon: Building2 },
  { email: "broker@qarin.sa", label: "وسيط", sub: "نيابة عن شركة مسار", icon: UserCog },
  { email: "nakheel@qarin.sa", label: "شركة تأمين", sub: "النخيل للتأمين", icon: ShieldCheck },
  { email: "dir@qarin.sa", label: "شركة تأمين", sub: "درع الصحة للتأمين", icon: ShieldCheck },
  { email: "mathalla@qarin.sa", label: "شركة تأمين", sub: "مظلة للتأمين التعاوني", icon: ShieldCheck },
  { email: "rawa@qarin.sa", label: "شركة تأمين", sub: "رواء للتأمين (لم تسعّر بعد)", icon: ShieldCheck },
  { email: "ia@qarin.sa", label: "هيئة التأمين", sub: "لوحة الرقابة", icon: Landmark },
];

export default function LoginPage() {
  const { login, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) router.replace(homeFor(user.role));
  }, [user, router]);

  async function doLogin(e: string, p: string) {
    setBusy(true);
    setError(null);
    try {
      const u = await login(e, p);
      router.push(homeFor(u.role));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    doLogin(email, password);
  };

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 md:px-16">
        <Logo />
        <h1 className="mt-10 text-3xl font-bold text-ink">تسجيل الدخول</h1>
        <form onSubmit={submit} className="mt-8 max-w-md space-y-4">
          <Field label="البريد الإلكتروني">
            <Input type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="كلمة المرور">
            <Input type="password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" disabled={busy} className="w-full py-3">دخول</Button>
          <p className="text-sm text-slate-500">
            شركة جديدة؟ <Link href="/register" className="font-semibold text-brand">سجّل شركتك</Link>
          </p>
        </form>
      </div>
      <div className="bg-ink px-6 py-12 text-white md:px-12">
        <h2 className="text-xl font-bold">حسابات العرض التوضيحي</h2>
        <p className="mt-1 text-sm text-white/70">دخول بنقرة واحدة لتجربة رحلة كل طرف. كلمة المرور لكل الحسابات: <span dir="ltr" className="font-mono">{DEMO_PASSWORD}</span></p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {demo.map(({ email: e, label, sub, icon: Icon }) => (
            <button
              key={e}
              disabled={busy}
              onClick={() => doLogin(e, DEMO_PASSWORD)}
              className="flex items-center gap-3 rounded-2xl bg-white/5 p-4 text-right transition hover:bg-white/10"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand"><Icon size={18} /></span>
              <span>
                <span className="block font-semibold">{label}</span>
                <span className="block text-xs text-white/60">{sub}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
