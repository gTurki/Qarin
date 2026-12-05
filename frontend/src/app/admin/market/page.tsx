"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { money } from "@/lib/format";
import type { RegulatorOverview } from "@/lib/types";
import { BarList } from "@/components/BarList";
import { MarketPanels } from "@/components/MarketPanels";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Card, Spinner, Stat } from "@/components/ui";

export default function MarketPage() {
  const { ready } = useRequireRole(["ADMIN"]);
  const [o, setO] = useState<RegulatorOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<RegulatorOverview>("/admin/overview").then(setO).catch((e) => setError(e.message));
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader title="مؤشرات السوق" sub="شفافية السوق ورصد الفجوات قبل التعاقد، لا بعد الشكوى. تُشارك مع هيئة التأمين." />
      {error && <Alert>{error}</Alert>}
      {!o && !error && <Spinner />}
      {o && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="فجوات كُشفت قبل التعاقد" value={o.gapsCaughtBeforeContract} sub="مستشفى ناقص، حد أقل، أعضاء غير مغطين" tone="dark" />
            <Stat label="العروض المقدّمة" value={o.totalQuotes} sub={`${o.awardedRfqs} طلبات تمت ترسيتها`} />
            <Stat label="متوسط نسبة المطابقة" value={`${o.avgCompliance.toFixed(1)}%`} />
            <Stat label="متوسط القسط للعضو" value={`${money(o.avgPremiumPerMember)} ريال`} sub="مجمّع، بدون أسماء" />
          </div>
          <Card className="mb-6">
            <h2 className="mb-4 font-bold text-ink">متوسط مطابقة عروض كل شركة للطلبات (%)</h2>
            <BarList unit="%" rows={o.insurers.map((i) => ({ label: i.nameAr, sub: `${i.quotes} عروض`, value: Math.round(i.avgCompliance) }))} />
          </Card>
          <MarketPanels m={o.market} />
        </>
      )}
    </Shell>
  );
}
