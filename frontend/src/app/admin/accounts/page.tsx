"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, KeyRound, Power, UserPlus, X } from "lucide-react";
import { api, post } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, roleLabels } from "@/lib/format";
import type { AdminCompany, AdminInsurer, AdminUser, IssuedPassword, Role } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Badge, Button, Card, Field, Input, SectionTitle, Select, Spinner, cx } from "@/components/ui";

const NEW = "new";

export default function AccountsPage() {
  return <Suspense><Accounts /></Suspense>;
}

/** Admin: provision, suspend and reset accounts; see every client company and insurer. */
function Accounts() {
  const { user: me, ready } = useRequireRole(["ADMIN"]);
  const params = useSearchParams();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [companies, setCompanies] = useState<AdminCompany[]>([]);
  const [insurers, setInsurers] = useState<AdminInsurer[]>([]);
  const [showForm, setShowForm] = useState(params.get("new") === "1");
  const [issued, setIssued] = useState<IssuedPassword | null>(null);
  const [filter, setFilter] = useState<Role | "ALL">("ALL");
  const [confirm, setConfirm] = useState<{ id: number; kind: "reset" | "active" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<AdminUser[]>("/admin/users").then(setUsers).catch((e) => setError(e.message));
    api<AdminCompany[]>("/admin/companies").then(setCompanies).catch(() => {});
    api<AdminInsurer[]>("/admin/insurers").then(setInsurers).catch(() => {});
  }, []);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function act(path: string, body?: unknown) {
    setError(null);
    try {
      const res = await post<IssuedPassword | AdminUser>(path, body);
      if ("temporaryPassword" in res) setIssued(res);
      setConfirm(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const shown = (users ?? []).filter((u) => filter === "ALL" || u.role === filter);

  return (
    <Shell ready={ready}>
      <PageHeader title="الحسابات والجهات" sub="لا يوجد تسجيل ذاتي: الإدارة تنشئ الحسابات وتسلّم كلمة مرور مؤقتة، والمستخدم يغيّرها أول دخول."
        actions={!showForm && <Button onClick={() => { setShowForm(true); setIssued(null); }}><UserPlus size={16} /> حساب جديد</Button>} />
      {error && <Alert>{error}</Alert>}

      {issued && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mint-line bg-mint-soft px-5 py-4">
          <div className="leading-7">
            <b>كلمة المرور المؤقتة لـ <span dir="ltr">{issued.user.email}</span>:</b>{" "}
            <code dir="ltr" className="rounded bg-white px-2 py-0.5 text-lg font-bold tracking-wide">{issued.temporaryPassword}</code>
            <div className="text-[13px] text-muted">تظهر مرة واحدة فقط. يُرجى تسليمها لصاحب الحساب عبر قناة آمنة، وسيُطلب منه تغييرها عند أول دخول.</div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => navigator.clipboard.writeText(issued.temporaryPassword)}><Copy size={16} /> نسخ</Button>
            <Button variant="ghost" onClick={() => setIssued(null)}><X size={16} /></Button>
          </div>
        </div>
      )}

      {showForm && (
        <NewAccount companies={companies} insurers={insurers} onCancel={() => setShowForm(false)}
          onCreated={(res) => { setIssued(res); setShowForm(false); load(); }} />
      )}

      <Card>
        <SectionTitle aside={
          <div className="flex gap-1">
            {(["ALL", "CLIENT", "INSURER", "ADMIN"] as const).map((r) => (
              <button key={r} onClick={() => setFilter(r)}
                className={cx("rounded-lg px-3 py-1 text-sm font-semibold", filter === r ? "bg-mint text-brand-dark" : "text-muted hover:bg-canvas")}>
                {r === "ALL" ? "الكل" : roleLabels[r]}
              </button>
            ))}
          </div>}>الحسابات</SectionTitle>
        {!users ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[15px]">
              <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">المستخدم</th><th className="text-right">الدور والجهة</th><th>الحالة</th><th>آخر دخول</th><th className="text-left">إجراءات</th></tr></thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id} className={cx("border-b border-divider", !u.active && "opacity-60")}>
                    <td className="px-3 py-2.5"><b>{u.fullName}</b><div className="text-[13px] text-muted" dir="ltr" style={{ textAlign: "right" }}>{u.email}</div></td>
                    <td>{roleLabels[u.role]}<div className="text-[13px] text-muted">{u.companyName ?? u.insurerName ?? "منصة قارن"}</div></td>
                    <td className="text-center">
                      {!u.active ? <Badge tone="red">موقوف</Badge> : u.mustChangePassword ? <Badge tone="amber">بانتظار تغيير كلمة المرور</Badge> : <Badge tone="green">نشط</Badge>}
                    </td>
                    <td className="text-center text-sm text-muted">{u.lastLoginAt ? date(u.lastLoginAt) : "لم يدخل بعد"}</td>
                    <td className="px-3">
                      {confirm?.id === u.id ? (
                        <div className="flex items-center justify-end gap-1">
                          <span className="text-[13px] text-muted">{confirm.kind === "reset" ? "سيتم إلغاء كلمة المرور الحالية." : u.active ? "لن يتمكن صاحب الحساب من الدخول." : ""}</span>
                          <Button variant={confirm.kind === "reset" || u.active ? "danger" : "primary"} className="px-3 py-1.5 text-sm"
                            onClick={() => confirm.kind === "reset" ? act(`/admin/users/${u.id}/reset-password`) : act(`/admin/users/${u.id}/active`, { active: !u.active })}>
                            {confirm.kind === "reset" ? "تأكيد إعادة التعيين" : u.active ? "تأكيد الإيقاف" : "تأكيد التفعيل"}
                          </Button>
                          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setConfirm(null)}>تراجع</Button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setConfirm({ id: u.id, kind: "reset" })}><KeyRound size={14} /> كلمة مؤقتة</Button>
                          {u.id !== me?.id && (
                            <Button variant={u.active ? "secondary" : "outline"} className="px-3 py-1.5 text-sm" onClick={() => setConfirm({ id: u.id, kind: "active" })}>
                              <Power size={14} /> {u.active ? "إيقاف" : "تفعيل"}
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle>شركات العملاء</SectionTitle>
          <table className="w-full text-[15px]">
            <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">الشركة</th><th>الحسابات</th><th>الطلبات</th></tr></thead>
            <tbody className="text-center">
              {companies.map((c) => (
                <tr key={c.id} className="border-b border-divider">
                  <td className="px-3 py-2.5 text-right"><b>{c.name}</b><div className="text-[13px] text-muted">{[c.sector, c.city, c.crNumber && `س.ت ${c.crNumber}`].filter(Boolean).join(" · ")}</div></td>
                  <td>{c.users}</td>
                  <td>{c.requests}{c.openRequests ? <span className="text-[13px] text-muted"> ({c.openRequests} مفتوح)</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <SectionTitle>شركات التأمين</SectionTitle>
          <table className="w-full text-[15px]">
            <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">الشركة</th><th>الحسابات</th><th>العروض</th><th>فاز بفئات</th></tr></thead>
            <tbody className="text-center">
              {insurers.map((i) => (
                <tr key={i.id} className="border-b border-divider">
                  <td className="px-3 py-2.5 text-right"><span className="me-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: i.color ?? "#475569" }} /><b>{i.nameAr}</b>
                    {i.pricingNow > 0 && <span className="text-[13px] text-muted"> · يسعّر {i.pricingNow}</span>}</td>
                  <td>{i.users}</td>
                  <td>{i.quotes}</td>
                  <td>{i.won}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </Shell>
  );
}

function NewAccount({ companies, insurers, onCancel, onCreated }: {
  companies: AdminCompany[]; insurers: AdminInsurer[]; onCancel: () => void; onCreated: (r: IssuedPassword) => void;
}) {
  const [role, setRole] = useState<Role>("CLIENT");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [org, setOrg] = useState<string>("");
  const [company, setCompany] = useState({ name: "", crNumber: "", sector: "", city: "", foundedOn: "" });
  const [insurer, setInsurer] = useState({ nameAr: "", nameEn: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isNew = org === NEW;
  const orgMissing = role !== "ADMIN" && (!org || (isNew && (role === "CLIENT" ? !company.name || !/^\d{10}$/.test(company.crNumber) : !insurer.nameAr || !insurer.nameEn)));
  const canSave = !!email && !!fullName && !orgMissing && !busy;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body = {
        email, fullName, role,
        companyId: role === "CLIENT" && !isNew ? Number(org) : null,
        newCompany: role === "CLIENT" && isNew ? { ...company, foundedOn: company.foundedOn || null } : null,
        insurerId: role === "INSURER" && !isNew ? Number(org) : null,
        newInsurer: role === "INSURER" && isNew ? insurer : null,
      };
      onCreated(await post<IssuedPassword>("/admin/users", body));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 border-brand">
      <SectionTitle aside={<Button variant="ghost" onClick={onCancel}><X size={16} /></Button>}>حساب جديد</SectionTitle>
      <div className="flex gap-2">
        {(["CLIENT", "INSURER", "ADMIN"] as const).map((r) => (
          <button key={r} onClick={() => { setRole(r); setOrg(""); }}
            className={cx("rounded-lg border px-4 py-2 text-sm font-semibold", role === r ? "border-brand bg-mint text-brand-dark" : "border-line text-muted")}>
            {r === "CLIENT" ? "عميل (صاحب عمل)" : r === "INSURER" ? "شركة تأمين" : "مدير منصة"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="الاسم الكامل *"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
        <Field label="البريد الإلكتروني *"><Input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        {role !== "ADMIN" && (
          <Field label={role === "CLIENT" ? "شركة العميل *" : "شركة التأمين *"}>
            <Select value={org} onChange={(e) => setOrg(e.target.value)}>
              <option value="">اختاروا…</option>
              {role === "CLIENT" ? companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>) : insurers.map((i) => <option key={i.id} value={i.id}>{i.nameAr}</option>)}
              <option value={NEW}>+ إضافة {role === "CLIENT" ? "شركة جديدة" : "شركة تأمين جديدة"}</option>
            </Select>
          </Field>
        )}
      </div>
      {isNew && role === "CLIENT" && (
        <div className="grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-3">
          <Field label="اسم الشركة *"><Input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} /></Field>
          <Field label="السجل التجاري (10 أرقام) *"><Input dir="ltr" inputMode="numeric" maxLength={10} value={company.crNumber} onChange={(e) => setCompany({ ...company, crNumber: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="تاريخ التأسيس"><Input type="date" value={company.foundedOn} onChange={(e) => setCompany({ ...company, foundedOn: e.target.value })} /></Field>
          <Field label="القطاع"><Input value={company.sector} onChange={(e) => setCompany({ ...company, sector: e.target.value })} /></Field>
          <Field label="المدينة"><Input value={company.city} onChange={(e) => setCompany({ ...company, city: e.target.value })} /></Field>
        </div>
      )}
      {isNew && role === "INSURER" && (
        <div className="grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-2">
          <Field label="الاسم بالعربي *"><Input value={insurer.nameAr} onChange={(e) => setInsurer({ ...insurer, nameAr: e.target.value })} /></Field>
          <Field label="الاسم باللغة الإنجليزية *"><Input dir="ltr" value={insurer.nameEn} onChange={(e) => setInsurer({ ...insurer, nameEn: e.target.value })} /></Field>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>إلغاء</Button>
        <Button disabled={!canSave} onClick={save}><UserPlus size={16} /> إنشاء الحساب</Button>
      </div>
    </Card>
  );
}
