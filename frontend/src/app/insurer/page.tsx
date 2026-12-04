"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Layers, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, roomLabels } from "@/lib/format";
import type { Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Badge, Button, Card, Empty, Spinner } from "@/components/ui";

/** Open requests this insurer has not priced yet. Pricing is optional; priced requests move to the offers dashboard. */
export default function InsurerHome() {
  const { user, ready } = useRequireRole(["INSURER"]);
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Rfq[]>("/insurer/rfqs").then(setRfqs).catch((e) => setError(e.message));
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader title={`الطلبات المتاحة · ${user?.insurerName ?? ""}`} sub="استعرضوا الطلبات، وسعّروا اللي يناسبكم. الطلبات اللي سعّرتوها تنتقل لصفحة متابعة عروضي." />
      {error && <Alert>{error}</Alert>}
      {!rfqs && !error && <Spinner />}
      {rfqs?.length === 0 && <Empty title="ما فيه طلبات متاحة حاليًا">الطلبات اللي سعّرتوها موجودة في متابعة عروضي.</Empty>}
      <div className="grid gap-4 md:grid-cols-2">
        {rfqs?.map((r) => {
          const rooms = [...new Set(r.classes.map((c) => roomLabels[c.benefits.roomType ?? "SHARED"]))].join("، ");
          return (
            <Card key={r.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[13px] text-muted" dir="ltr" style={{ textAlign: "right" }}>{r.reference}</div>
                  <div className="text-lg font-bold">{r.companyName}</div>
                  <div className="text-sm text-muted">{r.city} · بداية الوثيقة {date(r.policyStart)}</div>
                </div>
                {r.pricingStarted && <Badge tone="blue">جاري التسعير</Badge>}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-sm text-ink-soft">
                <span className="flex items-center gap-1"><Users size={16} /> {r.totalMembers} عضو</span>
                <span className="flex items-center gap-1"><Layers size={16} /> {r.classes.length} فئات · {rooms}</span>
                <span className="flex items-center gap-1"><CalendarDays size={16} /> آخر موعد {date(r.deadline)}</span>
              </div>
              <Link href={`/insurer/rfqs/${r.id}`} className="mt-4">
                <Button className="w-full" variant={r.pricingStarted ? "primary" : "outline"}>{r.pricingStarted ? "متابعة التسعير" : "استعراض الطلب"}</Button>
              </Link>
            </Card>
          );
        })}
      </div>
    </Shell>
  );
}
