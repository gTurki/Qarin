"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, FilePlus2, GitCompare, Pencil, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { dayText, useNow } from "@/lib/insurer";
import { useRequireRole } from "@/lib/auth";
import { date } from "@/lib/format";
import type { Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, Button, Card, SectionTitle, Spinner, cx } from "@/components/ui";

/** Client home: tracks the current request from draft to award. */
export default function ClientHome() {
  const { user, ready } = useRequireRole(["CLIENT"]);
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Rfq[]>("/client/rfqs").then(setRfqs).catch((e) => setError(e.message));
  }, [ready]);

  if (!rfqs) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;
  const current = rfqs[0];
  const previous = rfqs.slice(1);

  return (
    <Shell ready={ready}>
      <PageHeader title={`أهلًا ${user?.fullName.split(" ")[0] ?? ""}`} sub={user?.companyName ?? undefined} />
      {error && <Alert>{error}</Alert>}

      {!current ? (
        <Card className="flex flex-col items-center gap-4 py-12 text-center">
          <FilePlus2 size={40} className="text-brand" />
          <div className="text-2xl font-bold">ابدأوا أول طلب تأمين طبي</div>
          <div className="max-w-xl text-muted">ارفعوا تقرير المطالبات وملف الموظفين، واختاروا المنافع، ليصل الطلب إلى جميع شركات التأمين بالصيغة نفسها. <b className="text-brand">الطلب الأول مجاني.</b></div>
          <Link href="/client/rfqs/new"><Button className="px-6 py-3">طلب جديد <ArrowLeft size={16} /></Button></Link>
        </Card>
      ) : (
        <Tracker rfq={current} />
      )}

      <section className="grid gap-4 md:grid-cols-3">
        <Shortcut href="/client/real" icon={<Sparkles size={22} />} title="عروض حقيقية (AI)" text="عروض تأمين حقيقية قرأها الوكيل الذكي من ملفات PDF، مقارنة فئة بفئة." tone="ai" />
        <Shortcut href="/insights" icon={<BarChart3 size={22} />} title="مؤشرات وثيقتكم" text="أداء وثيقتكم الحالية: نسبة الخسارة، أعلى المطالبات، وتوقع التجديد." />
        <Shortcut href="/client/rfqs/new" icon={<FilePlus2 size={22} />} title="طلب جديد"
          text={current ? "طلب إضافي برسوم رمزية قدرها 99 ريالًا. التعديل الذي يتجاوز 10% من الأعضاء يتطلب طلبًا جديدًا." : "الطلب الأول مجاني."} />
      </section>

      {previous.length > 0 && (
        <Card>
          <SectionTitle>طلبات سابقة</SectionTitle>
          <div className="flex flex-col divide-y divide-divider">
            {previous.map((r) => (
              <Link key={r.id} href={`/client/rfqs/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3" style={{ color: "inherit" }}>
                <span className="font-semibold">{r.title} <span className="text-[13px] font-normal text-muted" dir="ltr">{r.reference}</span></span>
                <span className="flex items-center gap-3 text-sm text-muted"><StatusBadge status={r.status} /> {r.totalMembers} عضو · {r.quotesCount} عروض</span>
              </Link>
            ))}
          </div>
        </Card>
      )}
    </Shell>
  );
}

function Tracker({ rfq }: { rfq: Rfq }) {
  const now = useNow();
  const picked = rfq.classes.filter((c) => c.pickedQuoteId != null).length;
  const stages = [
    { label: "إنشاء الطلب", done: true, note: date(rfq.createdAt) },
    { label: "إرسال لشركات التأمين", done: rfq.status !== "DRAFT", note: rfq.publishedAt ? date(rfq.publishedAt) : "بانتظار الاعتماد" },
    { label: "استلام العروض", done: rfq.quotesCount > 0,
      note: [rfq.quotesCount ? `${rfq.quotesCount} عروض` : rfq.status === "DRAFT" ? "—" : "بانتظار أول عرض", rfq.pricingCount ? `${rfq.pricingCount} جاري التسعير` : null].filter(Boolean).join(" · ") },
    { label: "اختيار العروض", done: picked === rfq.classes.length && picked > 0, note: `${picked} من ${rfq.classes.length} فئات` },
    { label: "الترسية", done: rfq.status === "AWARDED", note: rfq.status === "AWARDED" ? "تمت" : `قبل ${date(rfq.policyStart)}` },
  ];
  const at = stages.findIndex((s) => !s.done);
  const daysLeft = rfq.deadline ? Math.ceil((new Date(rfq.deadline).getTime() - now) / 86400000) : null;

  return (
    <Card className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <StatusBadge status={rfq.status} /> <span dir="ltr">{rfq.reference}</span> · نسخة {rfq.revision}
          </div>
          <h2 className="text-2xl font-bold">{rfq.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {(rfq.status === "DRAFT" || rfq.status === "OPEN") && (
            <Link href={`/client/rfqs/${rfq.id}/edit`}><Button variant="secondary"><Pencil size={16} /> {rfq.status === "DRAFT" ? "إكمال الطلب" : "تعديل الطلب"}</Button></Link>
          )}
          <Link href={`/client/rfqs/${rfq.id}`}><Button><GitCompare size={16} /> {rfq.quotesCount ? "مقارنة العروض" : "تفاصيل الطلب"}</Button></Link>
        </div>
      </div>

      <ol className="grid gap-3 sm:grid-cols-5">
        {stages.map((s, i) => (
          <li key={s.label} className="relative flex flex-col items-center gap-2 text-center">
            {i < stages.length - 1 && <span className={cx("absolute top-4 hidden h-0.5 sm:block", stages[i + 1].done ? "bg-brand" : "bg-line")} style={{ right: "50%", width: "100%" }} />}
            <span className={cx("relative z-10 grid h-8 w-8 place-items-center rounded-full text-sm font-bold",
              s.done ? "bg-brand text-white" : i === at ? "border-2 border-brand bg-white text-brand" : "border border-line-strong bg-white text-muted")}>
              {s.done ? "✓" : i + 1}
            </span>
            <span className={cx("text-sm font-semibold", !s.done && i !== at && "text-muted")}>{s.label}</span>
            <span className="text-[12px] text-muted">{s.note}</span>
          </li>
        ))}
      </ol>

      <div className="grid gap-3 sm:grid-cols-4">
        <Fact label="الأعضاء" value={String(rfq.totalMembers)} />
        <Fact label="العروض المستلمة" value={rfq.pricingCount ? `${rfq.quotesCount} + ${rfq.pricingCount} قيد التسعير` : String(rfq.quotesCount)} strong />
        <Fact label="بداية الوثيقة" value={date(rfq.policyStart)} />
        <Fact label="آخر موعد للعروض" value={date(rfq.deadline)} sub={daysLeft != null && daysLeft >= 0 ? `متبقٍ ${dayText(daysLeft)}` : "انتهى الموعد"} />
      </div>
    </Card>
  );
}

function Fact({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={cx("rounded-xl px-4 py-3", strong ? "bg-brand text-white" : "bg-canvas")}>
      <div className={cx("text-[13px]", strong ? "text-white/80" : "text-muted")}>{label}</div>
      <div className="text-xl font-bold">{value}</div>
      {sub && <div className={cx("text-[13px]", strong ? "text-white/80" : "text-muted")}>{sub}</div>}
    </div>
  );
}

function Shortcut({ href, icon, title, text, tone }: { href: string; icon: React.ReactNode; title: string; text: string; tone?: "ai" }) {
  return (
    <Link href={href} style={{ color: "inherit" }}
      className={cx("flex flex-col gap-2 rounded-[14px] border bg-white p-5 transition hover:shadow-md", tone === "ai" ? "border-[#A9BEF5]" : "border-line")}>
      <span className={cx("grid h-10 w-10 place-items-center rounded-lg", tone === "ai" ? "bg-[#F5F8FF] text-up" : "bg-mint text-brand-dark")}>{icon}</span>
      <span className="text-lg font-bold">{title}</span>
      <span className="text-sm leading-6 text-muted">{text}</span>
    </Link>
  );
}
