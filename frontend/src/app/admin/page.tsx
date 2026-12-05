"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, FileText, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date } from "@/lib/format";
import type { AdminRfq, AdminStats } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Button, Card, SectionTitle, Spinner, Stat } from "@/components/ui";

/** Platform admin home: health of the platform at a glance. */
export default function AdminHome() {
  const { ready } = useRequireRole(["ADMIN"]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [rfqs, setRfqs] = useState<AdminRfq[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    api<AdminStats>("/admin/stats").then(setStats).catch((e) => setError(e.message));
    api<AdminRfq[]>("/admin/rfqs").then(setRfqs).catch(() => {});
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader title="إدارة منصة قارن" sub="الحسابات، والطلبات، ومؤشرات السوق في مكان واحد."
        actions={<Link href="/admin/accounts?new=1"><Button><UserPlus size={16} /> حساب جديد</Button></Link>} />
      {error && <Alert>{error}</Alert>}
      {!stats && !error && <Spinner />}
      {stats && (
        <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="شركات العملاء" value={stats.clients} />
          <Stat label="شركات التأمين" value={stats.insurers} />
          <Stat label="الحسابات" value={stats.users} sub={stats.suspended ? `${stats.suspended} موقوف` : "كلها نشطة"} />
          <Stat label="بانتظار تغيير كلمة المرور" value={stats.pendingPasswordChange} sub="حسابات جديدة لم تدخل بعد" />
          <Stat label="طلبات مفتوحة" value={stats.openRequests} tone="dark" />
          <Stat label="العروض المستلمة" value={stats.quotes} />
        </section>
      )}

      <Card>
        <SectionTitle aside={<Link href="/admin/requests" className="flex items-center gap-1 text-sm font-semibold text-brand">كل الطلبات <ArrowLeft size={14} /></Link>}>آخر الطلبات</SectionTitle>
        <div className="flex flex-col divide-y divide-divider">
          {rfqs.slice(0, 5).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                <b>{r.companyName}</b> <span className="text-[13px] text-muted" dir="ltr">{r.reference}</span>
                <span className="block text-sm text-muted">{r.members} عضو · {r.quotes} عروض{r.pricing ? ` · ${r.pricing} جاري التسعير` : ""} · آخر موعد {date(r.deadline)}</span>
              </span>
              <StatusBadge status={r.status} />
            </div>
          ))}
          {rfqs.length === 0 && <div className="py-3 text-muted">لا توجد طلبات حتى الآن.</div>}
        </div>
      </Card>

      <section className="grid gap-4 md:grid-cols-3">
        <Shortcut href="/admin/accounts" icon={<UserPlus size={22} />} title="الحسابات والجهات" text="إنشاء حسابات العملاء وشركات التأمين، إيقافها، وإعادة تعيين كلمات المرور." />
        <Shortcut href="/admin/requests" icon={<FileText size={22} />} title="كل الطلبات" text="متابعة كل الطلبات بأسماء العملاء، وإغلاق الطلب المكرر أو المخالف." />
        <Shortcut href="/admin/market" icon={<BarChart3 size={22} />} title="مؤشرات السوق" text="الفجوات المكتشفة قبل التعاقد ومستوى المنافع والأسعار المجمّعة." />
      </section>
    </Shell>
  );
}

function Shortcut({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} style={{ color: "inherit" }} className="flex flex-col gap-2 rounded-[14px] border border-line bg-white p-5 transition hover:shadow-md">
      <span className="grid h-10 w-10 place-items-center rounded-lg bg-mint text-brand-dark">{icon}</span>
      <span className="text-lg font-bold">{title}</span>
      <span className="text-sm leading-6 text-muted">{text}</span>
    </Link>
  );
}
