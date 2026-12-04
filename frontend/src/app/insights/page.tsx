"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import type { MarketInsights } from "@/lib/types";
import { MarketPanels } from "@/components/MarketPanels";
import { PolicyDashboard } from "@/components/PolicyDashboard";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Spinner } from "@/components/ui";

/** Clients see their own policy performance; insurers and the regulator see market benefit levels. */
export default function InsightsPage() {
  const { user, ready } = useRequireRole(["CLIENT", "BROKER", "INSURER", "REGULATOR"]);
  const isClient = user?.role === "CLIENT" || user?.role === "BROKER";
  const [m, setM] = useState<MarketInsights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !isClient) api<MarketInsights>("/insights/market").then(setM).catch((e) => setError(e.message));
  }, [ready, isClient]);

  if (isClient) {
    return (
      <Shell ready={ready}>
        <PageHeader title="مؤشرات أداء وثيقتكم" sub="كيف استُخدمت وثيقتكم الحالية، وش يعني هذا لسعر التجديد." />
        <PolicyDashboard />
      </Shell>
    );
  }

  return (
    <Shell ready={ready}>
      <PageHeader title="مستوى المنافع في السوق" sub="مؤشرات مجمّعة من كل الطلبات المنشورة على المنصة." />
      <Alert tone="blue"><Lock size={14} className="inline" /> المنافع مكشوفة، والأسعار سرية: هذه الصفحة لا تعرض أي سعر لأي شركة.</Alert>
      {error && <Alert>{error}</Alert>}
      {m ? <MarketPanels m={m} /> : !error && <Spinner />}
    </Shell>
  );
}
