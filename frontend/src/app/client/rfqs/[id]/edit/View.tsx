"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { RequestForm } from "@/components/RequestForm";
import { Shell } from "@/components/Shell";
import { Alert } from "@/components/ui";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import type { Rfq } from "@/lib/types";

export default function EditView() {
  const { id } = useParams<{ id: string }>();
  const { ready } = useRequireRole(["CLIENT", "BROKER"]);
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Rfq>(`/client/rfqs/${id}`).then(setRfq).catch((e) => setError(e.message));
  }, [ready, id]);

  if (!rfq) return <Shell ready={ready && !error}>{error && <Alert>{error}</Alert>}</Shell>;
  return <RequestForm existing={rfq} />;
}
