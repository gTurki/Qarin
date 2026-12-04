"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Award, Clock, Hourglass, PenLine, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, money } from "@/lib/format";
import type { Quote, Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Badge, Card, Empty, Spinner, cx } from "@/components/ui";

type Stage = "pricing" | "waiting" | "won" | "partial" | "lost" | "withdrawn";

const STAGES: Record<Stage, { label: string; tone: string; icon: ReactNode; note: string }> = {
  pricing: { label: "قيد التسعير", tone: "bg-up-bg text-up", icon: <PenLine size={18} />, note: "بدأتم التسعير وما أرسلتم العرض بعد" },
  waiting: { label: "بانتظار قرار العميل", tone: "bg-ask-bg text-ask", icon: <Hourglass size={18} />, note: "العرض وصل للعميل ويقارنه مع العروض الأخرى" },
  won: { label: "تمت الترسية لصالحكم", tone: "bg-ok-bg text-ok", icon: <Award size={18} />, note: "اختار العميل عرضكم لكل الفئات" },
  partial: { label: "تم اختيار عرضكم جزئيًا", tone: "bg-ok-bg text-ok", icon: <Award size={18} />, note: "اختار العميل عرضكم لبعض الفئات" },
  lost: { label: "لم يقع الاختيار على عرضكم", tone: "bg-down-bg text-down", icon: <XCircle size={18} />, note: "نشكركم على المشاركة. اختار العميل عرضًا آخر" },
  withdrawn: { label: "مسحوب", tone: "bg-canvas text-muted", icon: <Clock size={18} />, note: "سحبتم العرض" },
};

function stageOf(q: Quote): Stage {
  if (q.status === "WITHDRAWN") return "withdrawn";
  if (q.status === "ACCEPTED" || (q.pickedClasses > 0 && q.pickedClasses === q.totalClasses)) return "won";
  if (q.pickedClasses > 0) return "partial";
  if (q.status === "REJECTED" || q.rfqStatus === "AWARDED") return "lost";
  return "waiting";
}

/** Insurer dashboard: every request it engaged with, by stage. */
export default function MyQuotes() {
  const { ready } = useRequireRole(["INSURER"]);
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [pricing, setPricing] = useState<Rfq[]>([]);
  const [filter, setFilter] = useState<Stage | "all">("all");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    api<Quote[]>("/insurer/quotes").then(setQuotes).catch((e) => setError(e.message));
    api<Rfq[]>("/insurer/pricing").then(setPricing).catch(() => {});
  }, [ready]);

  if (!quotes) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;

  const rows = [
    ...pricing.map((r) => ({ key: `p${r.id}`, stage: "pricing" as Stage, rfqId: r.id, ref: r.reference, client: r.companyName, members: r.totalMembers, when: r.deadline, q: null as Quote | null })),
    ...quotes.map((q) => ({ key: `q${q.id}`, stage: stageOf(q), rfqId: q.rfqId, ref: q.rfqReference, client: q.companyName, members: q.currentMembers, when: q.submittedAt, q })),
  ];
  const count = (s: Stage) => rows.filter((r) => r.stage === s).length;
  const decided = count("won") + count("partial") + count("lost");
  const winRate = decided ? Math.round(((count("won") + count("partial")) / decided) * 100) : null;
  const shown = filter === "all" ? rows : rows.filter((r) => r.stage === filter);

  return (
    <Shell ready={ready}>
      <PageHeader title="متابعة عروضي" sub="كل طلب تعاملتم معه: وين وصل، ووش قرار العميل." />
      {error && <Alert>{error}</Alert>}

      <section className="grid gap-3 sm:grid-cols-5">
        {(["pricing", "waiting", "won", "partial", "lost"] as Stage[]).map((s) => (
          <button key={s} onClick={() => setFilter(filter === s ? "all" : s)}
            className={cx("rounded-[14px] border bg-white p-4 text-right transition", filter === s ? "border-brand ring-2 ring-brand/15" : "border-line hover:border-line-strong")}>
            <div className={cx("mb-2 inline-grid h-8 w-8 place-items-center rounded-lg", STAGES[s].tone)}>{STAGES[s].icon}</div>
            <div className="text-2xl font-bold">{count(s)}</div>
            <div className="text-[13px] text-muted">{STAGES[s].label}</div>
          </button>
        ))}
      </section>
      {winRate != null && (
        <div className="rounded-xl border border-line bg-white px-5 py-3 text-[15px]">
          نسبة الفوز في الطلبات المحسومة: <b className="text-brand">{winRate}%</b> <span className="text-muted">({count("won") + count("partial")} من {decided})</span>
        </div>
      )}

      {shown.length === 0 && <Empty title="ما فيه طلبات في هذي الحالة" />}
      <div className="flex flex-col gap-3">
        {shown.map((r) => {
          const st = STAGES[r.stage];
          return (
            <Link key={r.key} href={`/insurer/rfqs/${r.rfqId}`} style={{ color: "inherit" }}>
              <Card className="flex flex-wrap items-center justify-between gap-4 transition hover:shadow-md">
                <div className="flex items-center gap-3">
                  <span className={cx("grid h-10 w-10 place-items-center rounded-lg", st.tone)}>{st.icon}</span>
                  <div>
                    <div className="font-bold">{r.client} <span className="text-[13px] font-normal text-muted" dir="ltr">{r.ref}</span></div>
                    <div className="text-sm text-muted">
                      {r.members} عضو · {r.q ? `أُرسل ${date(r.when)}` : `آخر موعد ${date(r.when)}`}
                      {r.q?.offerFileName && <> · <span dir="ltr">{r.q.offerFileName}</span></>}
                    </div>
                    <div className="text-[13px] text-ink-soft">
                      {r.stage === "partial" && r.q ? `اختار العميل عرضكم لـ ${r.q.pickedClasses} من ${r.q.totalClasses} فئات` : st.note}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {r.q && <span className="font-semibold">{money(Math.round(r.q.totalPremium))} ريال</span>}
                  <span className={cx("rounded-full px-3 py-1 text-sm font-semibold", st.tone)}>{st.label}</span>
                  {r.q?.negotiationRequested && <Badge tone="blue">طلب مفاوضة</Badge>}
                  {r.q?.stale && <Badge tone="amber">الطلب تحدّث</Badge>}
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
