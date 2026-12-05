"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import type { MarketInsights } from "@/lib/types";
import { ClientPortfolio, PlatformActivity } from "@/components/ClientPortfolio";
import { useInsurerCounts } from "@/lib/insurer";
import { MarketPanels } from "@/components/MarketPanels";
import { PolicyDashboard } from "@/components/PolicyDashboard";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Spinner } from "@/components/ui";

/** Clients see their own policy performance; insurers and the admin see market benefit levels. */
export default function InsightsPage() {
  const { user, ready } = useRequireRole(["CLIENT", "INSURER", "ADMIN"]);
  const isClient = user?.role === "CLIENT";
  const isInsurer = user?.role === "INSURER";
  const counts = useInsurerCounts(ready && isInsurer);
  const [m, setM] = useState<MarketInsights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !isClient && !isInsurer) api<MarketInsights>("/insights/market").then(setM).catch((e) => setError(e.message));
  }, [ready, isClient, isInsurer]);

  if (isClient) {
    return (
      <Shell ready={ready}>
        <PageHeader title="مؤشرات أداء وثيقتكم" sub="كيف استُخدمت وثيقتكم الحالية، وأثر ذلك على سعر التجديد." />
        <PolicyDashboard />
      </Shell>
    );
  }

  if (isInsurer) {
    return (
      <Shell ready={ready} counts={counts}>
        <PageHeader title={<span className="flex flex-wrap items-center gap-3">أداء عملائي الحاليين <span className="rounded-full bg-gray-bg px-[11px] py-[3px] text-[13px] font-semibold text-gray">بيانات تجريبية</span></span>} />
        <ClientPortfolio />
        <PlatformActivity />
      </Shell>
    );
  }

  return (
    <Shell ready={ready}>
      <PageHeader title="مستوى المنافع في السوق" sub="مؤشرات مجمّعة من كل الطلبات المنشورة على المنصة." />
      {error && <Alert>{error}</Alert>}
      {m ? <MarketPanels m={m} /> : !error && <Spinner />}
    </Shell>
  );
}
