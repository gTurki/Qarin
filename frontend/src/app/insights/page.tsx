"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import type { MarketInsights } from "@/lib/types";
import { ClientPortfolio } from "@/components/ClientPortfolio";
import { MarketPanels } from "@/components/MarketPanels";
import { PolicyDashboard } from "@/components/PolicyDashboard";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Spinner } from "@/components/ui";

/** Clients see their own policy performance; insurers and the regulator see market benefit levels. */
export default function InsightsPage() {
  const { user, ready } = useRequireRole(["CLIENT", "BROKER", "INSURER", "REGULATOR"]);
  const isClient = user?.role === "CLIENT" || user?.role === "BROKER";
  const isInsurer = user?.role === "INSURER";
  const [m, setM] = useState<MarketInsights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !isClient && !isInsurer) api<MarketInsights>("/insights/market").then(setM).catch((e) => setError(e.message));
  }, [ready, isClient, isInsurer]);

  if (isClient) {
    return (
      <Shell ready={ready}>
        <PageHeader title="مؤشرات أداء وثيقتكم" sub="كيف استُخدمت وثيقتكم الحالية، وش يعني هذا لسعر التجديد." />
        <PolicyDashboard />
      </Shell>
    );
  }

  if (isInsurer) {
    return (
      <Shell ready={ready}>
        <PageHeader title="أداء العملاء" sub="أداء وثائق عملائكم: نسبة الخسارة واتجاهها ومواعيد التجديد." />
        <ClientPortfolio />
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
