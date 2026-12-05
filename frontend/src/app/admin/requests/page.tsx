"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban } from "lucide-react";
import { api, post } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, statusLabels } from "@/lib/format";
import type { AdminRfq, RfqStatus } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Button, Card, Spinner, cx } from "@/components/ui";

/** Admin: every request on the platform, with client names; close a duplicate or misused request. */
export default function AdminRequests() {
  const { ready } = useRequireRole(["ADMIN"]);
  const [rfqs, setRfqs] = useState<AdminRfq[] | null>(null);
  const [filter, setFilter] = useState<RfqStatus | "ALL">("ALL");
  const [confirming, setConfirming] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<AdminRfq[]>("/admin/rfqs").then(setRfqs).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function close(id: number) {
    setError(null);
    try {
      await post(`/admin/rfqs/${id}/close`);
      setConfirming(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const shown = (rfqs ?? []).filter((r) => filter === "ALL" || r.status === filter);

  return (
    <Shell ready={ready}>
      <PageHeader title="كل الطلبات" sub="تظهر أسماء العملاء للإدارة فقط، ولا تظهر لشركات التأمين." />
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-1">
        {(["ALL", "OPEN", "DRAFT", "AWARDED", "CLOSED"] as const).map((s) => (
          <button key={s} onClick={() => setFilter(s)}
            className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", filter === s ? "bg-mint text-brand-dark" : "text-muted hover:bg-white")}>
            {s === "ALL" ? "الكل" : statusLabels[s]} {rfqs && <span className="text-muted">({rfqs.filter((r) => s === "ALL" || r.status === s).length})</span>}
          </button>
        ))}
      </div>
      <Card>
        {!rfqs ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-[15px]">
              <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">الطلب</th><th>الحالة</th><th>الأعضاء</th><th>العروض</th><th>بداية الوثيقة</th><th>آخر موعد</th><th>الترسية</th><th /></tr></thead>
              <tbody className="text-center">
                {shown.map((r) => (
                  <tr key={r.id} className="border-b border-divider">
                    <td className="px-3 py-2.5 text-right"><b>{r.companyName}</b><div className="text-[13px] text-muted"><span dir="ltr">{r.reference}</span> · {r.title}</div></td>
                    <td><StatusBadge status={r.status} /></td>
                    <td>{r.members}<div className="text-[13px] text-muted">{r.classes} فئات</div></td>
                    <td>{r.quotes}{r.pricing > 0 && <div className="text-[13px] text-up">{r.pricing} جاري التسعير</div>}</td>
                    <td>{date(r.policyStart)}</td>
                    <td>{date(r.deadline)}</td>
                    <td className="text-sm">{r.awardedTo ?? "—"}</td>
                    <td className="px-3">
                      {(r.status === "OPEN" || r.status === "DRAFT") && (confirming === r.id ? (
                        <div className="flex justify-end gap-1">
                          <Button variant="danger" className="px-3 py-1.5 text-sm" onClick={() => close(r.id)}>تأكيد الإغلاق</Button>
                          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setConfirming(null)}>تراجع</Button>
                        </div>
                      ) : (
                        <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setConfirming(r.id)}><Ban size={14} /> إغلاق</Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Shell>
  );
}
