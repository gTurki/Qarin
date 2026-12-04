"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, money } from "@/lib/format";
import type { Quote } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Badge, Card, Empty, Spinner } from "@/components/ui";

const statusAr = { SUBMITTED: ["مقدّم", "amber"], ACCEPTED: ["مقبول - تمت الترسية", "green"], REJECTED: ["لم يُختر", "slate"], WITHDRAWN: ["مسحوب", "slate"] } as const;

export default function MyQuotes() {
  const { ready } = useRequireRole(["INSURER"]);
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Quote[]>("/insurer/quotes").then(setQuotes).catch((e) => setError(e.message));
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader title="عروضي" />
      {error && <Alert>{error}</Alert>}
      {!quotes && !error && <Spinner />}
      {quotes?.length === 0 && <Empty title="لم تقدّم عروضاً بعد" />}
      <div className="grid gap-3">
        {quotes?.map((q) => (
          <Link key={q.id} href={`/insurer/rfqs/${q.rfqId}`}>
            <Card className="flex flex-wrap items-center justify-between gap-3 hover:border-brand">
              <div>
                <div className="font-bold text-ink">{q.rfqTitle}</div>
                <div className="text-sm text-slate-500">{q.companyName} · <span dir="ltr">{q.rfqReference}</span> · قُدّم {date(q.submittedAt)}</div>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-semibold">{money(q.totalPremium)} ريال</span>
                <Badge tone={statusAr[q.status][1]}>{statusAr[q.status][0]}</Badge>
                {q.negotiationRequested && <Badge tone="blue">طلب مفاوضة</Badge>}
                {q.stale && <Badge tone="amber">الطلب تحدّث</Badge>}
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </Shell>
  );
}
