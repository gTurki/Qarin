"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Hospital, Lock, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date } from "@/lib/format";
import type { Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Badge, Button, Card, Empty, Spinner } from "@/components/ui";

export default function InsurerHome() {
  const { user, ready } = useRequireRole(["INSURER"]);
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Rfq[]>("/insurer/rfqs").then(setRfqs).catch((e) => setError(e.message));
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader title={`الطلبات المفتوحة · ${user?.insurerName ?? ""}`} sub="كل طلب مكتمل من البداية: المنافع والمستشفيات بالاسم وبيانات الأعضاء." />
      <div className="mb-6"><Alert tone="blue"><Lock size={14} className="inline" /> أسعار المنافسين سرية. تشوف عروضك أنت فقط، والعميل وحده يشوف كل الأسعار لطلبه.</Alert></div>
      {error && <Alert>{error}</Alert>}
      {!rfqs && !error && <Spinner />}
      {rfqs?.length === 0 && <Empty title="لا توجد طلبات مفتوحة حالياً" />}
      <div className="grid gap-4 md:grid-cols-2">
        {rfqs?.map((r) => {
          const hospitals = new Set(r.classes.flatMap((c) => c.hospitals.map((h) => h.id))).size;
          return (
            <Card key={r.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-ink">{r.title}</div>
                  <div className="text-sm text-slate-500">{r.companyName} · {r.sector} · {r.city}</div>
                </div>
                {r.myQuoteSubmitted ? <Badge tone="green">تم التسعير</Badge> : <Badge tone="amber">بانتظار تسعيرك</Badge>}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600">
                <span className="flex items-center gap-1"><Users size={16} /> {r.totalMembers} عضو</span>
                <span className="flex items-center gap-1"><Hospital size={16} /> {hospitals} مستشفى</span>
                <span>{r.classes.length} فئات</span>
                <span>آخر موعد {date(r.deadline)}</span>
              </div>
              <Link href={`/insurer/rfqs/${r.id}`} className="mt-4">
                <Button className="w-full" variant={r.myQuoteSubmitted ? "secondary" : "primary"}>{r.myQuoteSubmitted ? "عرض/تعديل التسعير" : "سعّر الطلب"}</Button>
              </Link>
            </Card>
          );
        })}
      </div>
    </Shell>
  );
}
