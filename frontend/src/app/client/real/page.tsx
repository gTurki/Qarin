"use client";

import { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { Shell } from "@/components/Shell";
import { ComparisonBoard, type BoardClass, type BoardNote, type BoardOffer, type Mark } from "@/components/ComparisonBoard";
import { Alert, Card, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { money } from "@/lib/format";
import type { RealCellStatus, RealOverview, RealRequest } from "@/lib/types";

const markOf: Record<RealCellStatus, Mark> = { MATCH: "ok", BETTER: "up", WORSE: "down", MISSING: "down", UNKNOWN: "ask", NA: "none" };

export default function RealOffersPage() {
  const { ready } = useRequireRole(["CLIENT"]);
  const [data, setData] = useState<RealOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [openWarnings, setOpenWarnings] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    api<RealOverview>("/client/real-offers").then(setData).catch((e) => setError(e.message));
  }, [ready]);

  const req = data?.requests[active];
  const board = useMemo(() => (req ? toBoard(req) : null), [req]);

  if (!data || !req || !board) return <Shell ready={ready}>{error ? <Alert>{error}</Alert> : <Spinner />}</Shell>;
  const stale = req.offers.filter((o) => o.census.stale);

  return (
    <Shell ready={ready}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full bg-[#F5F8FF] px-3 py-1.5 text-[13px] font-semibold text-up">
          <Sparkles size={14} /> عروض حقيقية مستخرجة من ملفات PDF بنموذج الذكاء الاصطناعي
        </span>
        {data.requests.map((r, i) => (
          <button key={r.id} onClick={() => { setActive(i); setPicks({}); }}
            className={cx("rounded-full px-3.5 py-1.5 text-sm font-semibold", i === active ? "bg-ink text-white" : "border border-line bg-white text-ink-soft")}>
            {r.companyName} · {r.members} عضو · {r.offers.length} عروض
          </button>
        ))}
      </div>

      <ComparisonBoard
        key={req.id}
        sub={`${req.offers.length} عروض على طلب ${req.companyName} · كل عرض مقارن بالطلب فئة بفئة، والقرار لكم`}
        headline={req.headlineAr}
        headlineDanger={req.offers.some((o) => o.cheapest && !o.recommended && o.redCount > 0)}
        banner={stale.length > 0 && (
          <div className="rounded-xl border border-note-line bg-ask-bg px-5 py-4 text-note-text">
            <strong>{stale.map((o) => o.insurerShort).join(" و")} {stale.length === 1 ? "مبني" : "مبنية"} على بيانات أعضاء قديمة:</strong>{" "}
            {stale.map((o) => o.census.messageAr).join(" · ")}. الأسعار ممكن تتغير.
          </div>
        )}
        offers={board.offers}
        classes={board.classes.map((c) => ({ ...c, pickedOfferId: picks[c.key] ?? null }))}
        otherDiffs={board.otherDiffs}
        notes={board.notes}
        canPick
        onConfirmPick={(classKey, offerId) => setPicks((p) => ({ ...p, [classKey]: offerId }))}
        onUnpick={(classKey) => setPicks((p) => { const n = { ...p }; delete n[classKey]; return n; })}
        pickNote="هذه عروض حقيقية لأغراض العرض فقط، ولا يُرسل الاختيار إلى أي جهة."
      />

      <Card>
        <h2 className="mb-3 text-lg font-bold">ملاحظات النموذج أثناء الاستخراج</h2>
        <div className="flex flex-wrap gap-2">
          {req.offers.map((o) => (
            <button key={o.id} onClick={() => setOpenWarnings(openWarnings === o.id ? null : o.id)}
              className={cx("rounded-full px-3 py-1.5 text-sm font-semibold", openWarnings === o.id ? "bg-ink text-white" : "bg-canvas text-ink-soft")}>
              {o.insurerShort} ({o.warnings.length})
            </button>
          ))}
        </div>
        {openWarnings && (
          <ul className="mt-3 list-disc space-y-1.5 pr-5 text-sm leading-relaxed text-ink-soft">
            {req.offers.find((o) => o.id === openWarnings)?.warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        )}
      </Card>
    </Shell>
  );
}

/** AI-extracted offers → the shared board. */
function toBoard(req: RealRequest) {
  const offers: BoardOffer[] = req.offers.map((o) => {
    const tags: BoardOffer["tags"] = [];
    if (o.recommended) tags.push({ label: "الموصى به", tone: "green" });
    if (o.cheapest) tags.push({ label: "الأرخص للعضو", tone: "amber" });
    if (o.redCount > 0) tags.push({ label: `${o.redCount} نقص جوهري`, tone: "red" });
    if (o.status === "indicative") tags.push({ label: "سعر إرشادي", tone: "slate" });
    if (o.census.stale) tags.push({ label: "بيانات أعضاء قديمة", tone: "amber" });
    return { id: o.id, name: o.insurerShort, fullName: o.insurer, tags, danger: o.redCount > 0, recommended: o.recommended };
  });

  const classes: BoardClass[] = req.classes.map((m) => {
    const theirName: BoardClass["theirName"] = {};
    const prices: BoardClass["prices"] = {};
    const cardNotes: BoardClass["cardNotes"] = {};
    req.offers.forEach((o) => {
      const c = o.classes.find((x) => x.key === m.key);
      theirName[o.id] = c ? [c.rawName, c.network].filter(Boolean).join(" · ") : null;
      prices[o.id] = {
        perPerson: c?.classTotal != null && m.members > 0 ? c.classTotal / m.members : null,
        classTotal: c?.classTotal ?? null,
        note: o.status === "indicative" ? "إرشادي" : undefined,
      };
      const red = o.flags.filter((f) => f.severity === "RED" && f.className === m.label).length;
      cardNotes[o.id] = red > 0 ? `${red} نقص جوهري في هذه الفئة` : "يحقق الطلب في البنود المقارنة";
    });
    const rows: BoardClass["rows"] = m.rows.map((r) => {
      const first = Object.values(r.byOffer)[0];
      return {
        label: r.label,
        required: first?.required && first.required !== "—" ? first.required : "غير محدد",
        cells: Object.fromEntries(req.offers.map((o) => {
          const c = r.byOffer[o.id];
          return [o.id, c && { mark: markOf[c.status], text: c.offered, page: c.source?.page ?? null, source: c.source?.text ?? null }];
        })),
      };
    });

    const priced = req.offers
      .map((o) => ({ name: o.insurerShort, v: prices[o.id]?.perPerson }))
      .filter((x): x is { name: string; v: number } => x.v != null)
      .sort((a, b) => a.v - b.v);
    const summary: string[] = [];
    if (priced.length > 1) {
      summary.push(`فرق السعر بين الأقل والأعلى ${money(Math.round(priced.at(-1)!.v - priced[0].v))} ريال للشخص (${priced.map((p) => `${p.name} ${money(Math.round(p.v))}`).join(" · ")}).`);
    }
    req.offers.forEach((o) => {
      const red = o.flags.filter((f) => f.severity === "RED" && f.className === m.label);
      if (red.length) summary.push(`${o.insurerShort}: ${red.map((f) => f.messageAr).join("، ")}.`);
      const ask = o.flags.filter((f) => f.severity === "ORANGE" && f.className === m.label);
      if (ask.length) summary.push(`${o.insurerShort} تحتاج توضيح: ${ask.map((f) => f.messageAr).join("، ")}.`);
    });
    req.offers.filter((o) => o.census.stale).forEach((o) => summary.push(`${o.insurerShort}: ${o.census.messageAr}.`));
    if (summary.length <= 1) summary.push("جميع العروض تحقق الطلب في البنود المقارنة لهذه الفئة.");

    return { key: m.key, label: m.label, members: m.members, theirName, prices, rows, cardNotes, summary };
  });

  const otherDiffs = (classKey: string): BoardNote[] => {
    const label = req.classes.find((c) => c.key === classKey)?.label;
    const out: BoardNote[] = [];
    req.offers.forEach((o) => {
      o.flags.filter((f) => f.className === label && f.severity === "ORANGE").forEach((f) => out.push({ who: o.insurerShort, mark: "ask", text: f.messageAr }));
      o.extras.slice(0, 2).forEach((e) => out.push({ who: o.insurerShort, mark: "up", text: `${e.name}${e.note ? `: ${e.note}` : ""}${e.page ? ` (ص ${e.page})` : ""}` }));
    });
    return out;
  };

  const notes: BoardNote[] = req.offers.map((o) => ({
    who: o.insurerShort,
    text: [
      o.status === "indicative" ? "سعر إرشادي (INDICATIVE)" : o.status ? `حالة السعر: ${o.status}` : null,
      o.totalInclVat != null ? `الإجمالي شامل الضريبة ${money(Math.round(o.totalInclVat))} ريال` : null,
      o.quoteRef ? `رقم العرض ${o.quoteRef}` : null,
      o.quoteDate ? `بتاريخ ${o.quoteDate}` : null,
    ].filter(Boolean).join(" · "),
  }));

  return { offers, classes, otherDiffs, notes };
}
