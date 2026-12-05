"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { post } from "@/lib/api";
import { useAuth, useRequireRole } from "@/lib/auth";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Button, Card, Field, Input } from "@/components/ui";

/** Accounts are provisioned by Qarin; users replace the initial password here. */
export default function PasswordPage() {
  const { ready } = useRequireRole(["CLIENT", "INSURER", "ADMIN"]);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const { user, refresh } = useAuth();
  const forced = !!user?.mustChangePassword;

  const problem = next && next.length < 8 ? "كلمة المرور 8 أحرف على الأقل" : again && again !== next ? "كلمتا المرور غير متطابقتين" : null;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await post("/auth/password", { currentPassword: current, newPassword: next });
      setDone(true);
      setCurrent(""); setNext(""); setAgain("");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell ready={ready}>
      <PageHeader title="تغيير كلمة المرور" sub="أنشأ فريق قارن هذا الحساب. يُرجى تغيير كلمة المرور المؤقتة إلى كلمة مرور خاصة بكم." />
      {forced && <Alert tone="amber">تم دخولكم بكلمة مرور مؤقتة صادرة من إدارة قارن. يُرجى تغييرها أولًا للوصول إلى بقية المنصة.</Alert>}
      <Card className="max-w-lg">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-brand" /> كلمة مرور جديدة</div>
          <Field label="كلمة المرور الحالية"><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
          <Field label="كلمة المرور الجديدة" hint="8 أحرف على الأقل"><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          <Field label="تأكيد كلمة المرور الجديدة"><Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
          {problem && <Alert tone="amber">{problem}</Alert>}
          {error && <Alert>{error}</Alert>}
          {done && <Alert tone="green">تم تغيير كلمة المرور.</Alert>}
          <Button disabled={busy || !current || !next || next !== again || !!problem} onClick={save}>حفظ كلمة المرور</Button>
        </div>
      </Card>
    </Shell>
  );
}
