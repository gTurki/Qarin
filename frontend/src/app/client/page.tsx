"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FilePlus2, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date } from "@/lib/format";
import type { Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Button, Card, Empty, Spinner, Stat } from "@/components/ui";

export default function ClientHome() {
  const { user, ready } = useRequireRole(["CLIENT", "BROKER"]);
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Rfq[]>("/client/rfqs").then(setRfqs).catch((e) => setError(e.message));
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader
        title={`طلبات ${user?.companyName ?? ""}`}
        sub="طلب واحد يصل لكل شركات التأمين المشاركة، والمقارنة جاهزة بمجرد وصول العروض."
        actions={<Link href="/client/rfqs/new"><Button><FilePlus2 size={16} /> طلب عروض جديد</Button></Link>}
      />
      {error && <Alert>{error}</Alert>}
      {!rfqs && !error && <Spinner />}
      {rfqs && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="إجمالي الطلبات" value={rfqs.length} />
            <Stat label="طلبات مفتوحة" value={rfqs.filter((r) => r.status === "OPEN").length} />
            <Stat label="العروض المستلمة" value={rfqs.reduce((s, r) => s + r.quotesCount, 0)} tone="dark" />
          </div>
          {rfqs.length === 0 ? (
            <Empty title="لا توجد طلبات بعد">ابدأ بطلب عروض جديد: حدد المستشفيات والمنافع مرة واحدة.</Empty>
          ) : (
            <div className="grid gap-4">
              {rfqs.map((r) => (
                <Link key={r.id} href={`/client/rfqs/${r.id}`}>
                  <Card className="flex flex-wrap items-center justify-between gap-4 transition hover:border-brand">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink">{r.title}</span>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-1 text-xs text-slate-500" dir="rtl">
                        <span dir="ltr">{r.reference}</span> · {r.classes.length} فئات · آخر موعد {date(r.deadline)}
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <span className="flex items-center gap-1 text-slate-600"><Users size={16} /> {r.totalMembers} عضو</span>
                      <span className="rounded-xl bg-mint px-3 py-2 font-semibold text-ink">{r.quotesCount} عروض</span>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
