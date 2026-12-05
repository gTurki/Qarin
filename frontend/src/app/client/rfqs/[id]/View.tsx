"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Pencil, Send, Sparkles } from "lucide-react";
import { api, del, post } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { date, forClass, hiddenBenefitKeys, money, roomLabels } from "@/lib/format";
import type { CellStatus, Comparison, Rfq, Summary } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { StatusBadge } from "@/components/StatusBadge";
import { ComparisonBoard, type BoardClass, type BoardNote, type BoardOffer, type Mark } from "@/components/ComparisonBoard";
import { Alert, Badge, Button, Card, Empty, Spinner } from "@/components/ui";

const markOf: Record<CellStatus, Mark> = { MATCH: "ok", BETTER: "up", WORSE: "down", MISSING: "down" };

export default function RfqPage() {
  const { id } = useParams<{ id: string }>();
  const { ready } = useRequireRole(["CLIENT"]);
  const [data, setData] = useState<Comparison | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Comparison>(`/client/rfqs/${id}/comparison`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function action(path: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await post<Rfq>(`/client/rfqs/${id}/${path}`);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function loadSummary() {
    setSummaryBusy(true);
    try {
      setSummary(await api<Summary>(`/client/rfqs/${id}/summary`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSummaryBusy(false);
    }
  }

  const board = useMemo(() => (data ? toBoard(data) : null), [data]);

  if (!data || !board) {
    return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;
  }
  const { rfq, quotes } = data;
  const stale = quotes.filter((q) => q.stale);
  const canEdit = rfq.status === "DRAFT" || rfq.status === "OPEN";
  const header = (
    <span className="flex flex-wrap items-center gap-2">
      <StatusBadge status={rfq.status} />
      <Badge tone="teal">نسخة {rfq.revision}</Badge>
      <span dir="ltr">{rfq.reference}</span> · {rfq.companyName} · {rfq.totalMembers} عضو · آخر موعد {date(rfq.deadline)}
    </span>
  );
  const editButton = canEdit && (
    <Link href={`/client/rfqs/${rfq.id}/edit`}>
      <Button variant="secondary"><Pencil size={16} /> {rfq.status === "OPEN" ? "تعديل الطلب (نسخة جديدة)" : "تعديل المسودة"}</Button>
    </Link>
  );

  if (quotes.length === 0) {
    return (
      <Shell ready={ready}>
        <PageHeader title={rfq.title} sub={header} actions={<>
          {editButton}
          {rfq.status === "DRAFT" && <Button disabled={busy} onClick={() => action("publish")}><Send size={16} /> إرسال لكل شركات التأمين</Button>}
        </>} />
        {error && <Alert>{error}</Alert>}
        <Empty title={rfq.status === "DRAFT" ? "الطلب مسودة" : "بانتظار عروض شركات التأمين"}>
          {rfq.status === "DRAFT" ? "أرسلوا الطلب ليصل إلى جميع شركات التأمين المشاركة بالصيغة نفسها." : `${rfq.pricingCount ? `${rfq.pricingCount} من شركات التأمين جاري التسعير الآن. ` : ""}تظهر المقارنة هنا تلقائيًا فور وصول أول عرض.`}
        </Empty>
        <div className="grid gap-4 md:grid-cols-2">
          {rfq.classes.map((c) => (
            <Card key={c.id}>
              <div className="mb-2 font-bold">{c.name} · {c.totalMembers} عضو</div>
              <div className="text-sm text-muted">
                {roomLabels[c.benefits.roomType ?? "SHARED"]} · أسنان {money(c.benefits.dentalLimit)} · نظارات {money(c.benefits.opticalLimit)} · تحمل {c.benefits.opCopayPercent ?? 0}%
              </div>
              <div className="mt-3 flex flex-wrap gap-1">{c.hospitals.map((h) => <Badge key={h.id} tone="teal">{h.nameAr}</Badge>)}</div>
            </Card>
          ))}
        </div>
      </Shell>
    );
  }

  const banner = stale.length > 0 && (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-note-line bg-ask-bg px-5 py-4 text-note-text">
      <div>
        <strong>{stale.length === quotes.length ? "كل العروض" : `${stale.length} من العروض`} مبنية على نسخة قديمة من الطلب،</strong>{" "}
        وطلبكم الحالي نسخة {rfq.revision} ({rfq.totalMembers} عضو). قد تتغير الأسعار، وسيصل إلى شركات التأمين تنبيه لتحديث عروضها.
      </div>
    </div>
  );

  return (
    <Shell ready={ready}>
      {error && <Alert>{error}</Alert>}
      <ComparisonBoard
        title={rfq.title}
        sub={<span className="flex flex-col gap-1">{header}<span>{quotes.length} عروض على طلبكم{rfq.pricingCount > 0 && <b className="text-up"> · {rfq.pricingCount === 1 ? "شركة تأمين" : `${rfq.pricingCount} شركات تأمين`} جاري التسعير الآن</b>} · كل عرض مقارن بطلبكم فئة بفئة، والقرار لكم</span></span>}
        headline={data.headlineAr}
        headlineDanger={quotes.some((q) => q.quoteId === data.cheapestTotalQuoteId && q.redFlags > 0 && q.quoteId !== data.recommendedQuoteId)}
        banner={banner}
        offers={board.offers}
        classes={board.classes.map((c) => ({
          ...c,
          summary: summary ? summary.textAr.split("\n").map((s) => s.replace(/^•\s*/, "")).filter(Boolean) : c.summary,
        }))}
        otherDiffs={board.otherDiffs}
        notes={board.notes}
        summaryTitle={(c) => (summary ? "ملخص العروض" : `ملخص الفروقات ${forClass(c.label)}`)}
        summaryAction={!summary && (
          <Button variant="secondary" disabled={summaryBusy} onClick={loadSummary}>
            <Sparkles size={16} /> {summaryBusy ? "جاري التحليل..." : "ملخص كامل بالذكاء الاصطناعي"}
          </Button>
        )}
        canPick={rfq.status !== "DRAFT"}
        onConfirmPick={async (classKey, offerId) => {
          await post<Rfq>(`/client/rfqs/${id}/classes/${classKey}/pick/${offerId}`);
          load();
        }}
        onUnpick={async (classKey) => {
          await del<Rfq>(`/client/rfqs/${id}/classes/${classKey}/pick`);
          load();
        }}
        pickNote={rfq.classes.every((c) => c.pickedQuoteId != null) ? "" : "عند اختيار عرض لجميع الفئات، يُرسى الطلب وتُبلَّغ شركات التأمين."}
        actions={<>
          {editButton}
          {rfq.status === "OPEN" && (
            <Button variant="secondary" disabled={busy} onClick={() => action("close", "إغلاق الطلب يوقف استقبال عروض جديدة. متابعة؟")}>إغلاق استقبال العروض</Button>
          )}
        </>}
        pageLabel="ص"
        negotiated={Object.fromEntries(quotes.map((q) => [String(q.quoteId), q.negotiationRequested]))}
        onNegotiate={rfq.status === "DRAFT" ? undefined : async (offerId, note) => {
          await post<Rfq>(`/client/rfqs/${id}/quotes/${offerId}/negotiate`, { note });
          load();
        }}
      />
    </Shell>
  );
}

/** Platform comparison → the shared board. */
function toBoard(data: Comparison) {
  const { rfq, quotes } = data;
  const offers: BoardOffer[] = quotes.map((q) => {
    const tags: BoardOffer["tags"] = [];
    if (q.quoteId === data.recommendedQuoteId) tags.push({ label: "الموصى به", tone: "green" });
    if (q.quoteId === data.cheapestTotalQuoteId) tags.push({ label: "الأرخص بالإجمالي", tone: "amber" });
    if (q.redFlags > 0) tags.push({ label: `${q.redFlags} نقص جوهري`, tone: "red" });
    if (q.stale) tags.push({ label: `مبني على نسخة ${q.rfqRevision}`, tone: "amber" });
    return {
      id: String(q.quoteId), name: q.insurer.nameAr, tags,
      danger: q.redFlags > 0, recommended: q.quoteId === data.recommendedQuoteId,
    };
  });

  const classes: BoardClass[] = rfq.classes.map((rc) => {
    const per = quotes.map((q) => ({ q, c: q.classes.find((x) => x.rfqClassId === rc.id) }));
    const theirName: BoardClass["theirName"] = {};
    const prices: BoardClass["prices"] = {};
    const cardNotes: BoardClass["cardNotes"] = {};
    per.forEach(({ q, c }) => {
      const id = String(q.quoteId);
      theirName[id] = c ? [c.insurerClassName, c.networkName].filter(Boolean).join(" · ") || null : null;
      prices[id] = c ? { perPerson: c.coveredMembers > 0 ? c.premium / c.coveredMembers : null, classTotal: c.premium } : undefined;
      const red = q.flags.filter((f) => f.severity === "RED" && f.className === rc.name).length;
      cardNotes[id] = !c ? "لم يُسعّر هذه الفئة" : red > 0 ? `${red} نقص جوهري في هذه الفئة` : "يحقق طلبكم في هذه الفئة";
    });

    const rows: BoardClass["rows"] = [];
    // Members priced
    rows.push({
      label: "الأعضاء المؤمَّنون", required: `${rc.totalMembers} عضو`,
      cells: Object.fromEntries(per.map(({ q, c }) => [String(q.quoteId), c && {
        mark: (c.coveredMembers < c.requestedMembers ? "down" : "ok") as Mark,
        text: `${c.coveredMembers} من ${c.requestedMembers}`,
        sub: c.coveredMembers < c.requestedMembers ? "فئات أعضاء غير مسعّرة" : undefined,
      }])),
    });
    // Network, then hospital by hospital (compared by name, never by network label)
    const requested = rc.hospitals;
    if (requested.length) rows.push({
      label: "الشبكة", required: `${requested.length} مستشفيات مطلوبة`,
      cells: Object.fromEntries(per.map(({ q, c }) => {
        if (!c) return [String(q.quoteId), undefined];
        const got = c.hospitals.filter((h) => h.requested && h.included).length;
        const extra = c.hospitals.filter((h) => !h.requested).length;
        const missing = c.hospitals.filter((h) => h.requested && !h.included).map((h) => h.nameAr);
        return [String(q.quoteId), {
          mark: (missing.length ? "down" : extra ? "up" : "ok") as Mark,
          text: `${got} من ${requested.length}`,
          sub: missing.length ? `${missing.join("، ")} غير مشمول` : extra ? `+ ${extra} مستشفى إضافي` : undefined,
        }];
      })),
    });
    requested.forEach((h) => rows.push({
      label: h.nameAr, required: "", child: true,
      cells: Object.fromEntries(per.map(({ q, c }) => {
        const inc = c?.hospitals.find((x) => x.hospitalId === h.id)?.included;
        return [String(q.quoteId), c && { mark: (inc ? "ok" : "down") as Mark, text: inc ? "مشمول" : "غير مشمول" }];
      })),
    }));
    // Benefits, field by field
    const first = per.find((p) => p.c)?.c;
    first?.benefits.forEach((b, idx) => {
      if (hiddenBenefitKeys.has(b.key)) return;
      rows.push({
        label: b.labelAr, required: b.requested === "—" ? "غير محدد" : b.requested,
        cells: Object.fromEntries(per.map(({ q, c }) => {
          const cell = c?.benefits[idx];
          return [String(q.quoteId), cell && { mark: b.requested === "—" ? "none" : markOf[cell.status], text: cell.offered }];
        })),
      });
    });

    // Summary bullets for this class
    const priced = per.filter((p) => p.c && p.c.coveredMembers > 0).map((p) => ({ name: p.q.insurer.nameAr, v: p.c!.premium / p.c!.coveredMembers }));
    const summary: string[] = [];
    if (priced.length > 1) {
      const sorted = [...priced].sort((a, b) => a.v - b.v);
      summary.push(`فرق السعر بين الأقل والأعلى ${money(Math.round(sorted.at(-1)!.v - sorted[0].v))} ريال للشخص (${sorted.map((s) => `${s.name} ${money(Math.round(s.v))}`).join(" · ")}).`);
    }
    per.forEach(({ q }) => {
      const red = q.flags.filter((f) => f.severity === "RED" && f.className === rc.name);
      if (red.length) summary.push(`${q.insurer.nameAr}: ${red.map((f) => f.messageAr).join("، ")}.`);
    });
    if (per.every(({ q }) => !q.flags.some((f) => f.severity === "RED" && f.className === rc.name))) summary.push("جميع العروض تحقق طلبكم في هذه الفئة.");
    const staleCount = quotes.filter((q) => q.stale).length;
    if (staleCount) summary.push(`${staleCount} من العروض مبنية على نسخة قديمة من الطلب، وطلبكم الحالي نسخة ${rfq.revision} (${rfq.totalMembers} عضو).`);

    return {
      key: String(rc.id), label: rc.name, members: rc.totalMembers, theirName, prices, rows, cardNotes,
      pickedOfferId: rc.pickedQuoteId == null ? null : String(rc.pickedQuoteId), summary,
    };
  });

  const otherDiffs = (classKey: string): BoardNote[] => {
    const rc = rfq.classes.find((c) => String(c.id) === classKey);
    const out: BoardNote[] = [];
    quotes.forEach((q) => {
      q.flags
        .filter((f) => (f.className === rc?.name && f.severity !== "RED") || (f.className == null && f.category !== "REVISION"))
        .forEach((f) => out.push({ who: q.insurer.nameAr, mark: f.severity === "GREEN" ? "up" : "ask", text: f.messageAr }));
    });
    return out;
  };

  const notes: BoardNote[] = [
    ...quotes.map((q) => ({
      who: q.insurer.nameAr,
      text: `الإجمالي شامل الضريبة ${money(Math.round(q.totalWithVat))} ريال · ${q.coveredMembers} من ${q.requestedMembers} عضو${q.notes ? ` · ${q.notes}` : ""}`,
    })),
    ...quotes.filter((q) => q.stale).map((q) => ({ who: q.insurer.nameAr, text: `العرض مبني على نسخة ${q.rfqRevision} من الطلب${q.membersAtSubmit ? ` (${q.membersAtSubmit} عضو)` : ""}.` })),
  ];

  return { offers, classes, otherDiffs, notes };
}
