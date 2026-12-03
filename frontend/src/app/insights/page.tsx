"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import type { MarketInsights } from "@/lib/types";
import { MarketPanels } from "@/components/MarketPanels";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Spinner } from "@/components/ui";

export default function InsightsPage() {
  const { ready } = useRequireRole(["CLIENT", "BROKER", "INSURER", "REGULATOR"]);
  const [m, setM] = useState<MarketInsights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<MarketInsights>("/insights/market").then(setM).catch((e) => setError(e.message));
  }, [ready]);

  return (
    <Shell ready={ready}>
      <PageHeader title="مستوى المنافع في السوق" sub="مؤشرات مجمّعة من كل الطلبات المنشورة على المنصة." />
      <div className="mb-6"><Alert tone="blue"><Lock size={14} className="inline" /> المنافع مكشوفة، والأسعار سرية: هذه الصفحة لا تعرض أي سعر لأي شركة.</Alert></div>
      {error && <Alert>{error}</Alert>}
      {m ? <MarketPanels m={m} /> : !error && <Spinner />}
    </Shell>
  );
}
