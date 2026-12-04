"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Printer } from "lucide-react";
import { money } from "@/lib/format";
import { AiTag, Button, Card, cx } from "./ui";

/** ✓ meets the request · ↑ above it · ↓ below it · ؟ needs confirmation · — not requested. */
export type Mark = "ok" | "up" | "down" | "ask" | "none";

export interface BoardCell {
  mark: Mark;
  text: string;
  sub?: string;
  page?: number | null;
  source?: string | null;
}

export interface BoardRow {
  label: string;
  required: string;
  /** Indented rows (e.g. single hospitals under the network row). */
  child?: boolean;
  cells: Record<string, BoardCell | undefined>;
}

export interface BoardPrice {
  perPerson: number | null;
  classTotal: number | null;
  note?: string;
}

export interface BoardClass {
  key: string;
  label: string;
  members: number;
  /** Insurer's own class name per offer, shown in the column header. */
  theirName: Record<string, string | null | undefined>;
  prices: Record<string, BoardPrice | undefined>;
  rows: BoardRow[];
  /** Short notes per offer for this class (shown under the card price). */
  cardNotes: Record<string, string | undefined>;
  pickedOfferId?: string | null;
  summary: string[];
}

export interface BoardOffer {
  id: string;
  name: string;
  fullName?: string;
  tags: { label: string; tone: "red" | "amber" | "green" | "slate" }[];
  danger?: boolean;
  recommended?: boolean;
}

export interface BoardNote {
  mark?: Mark;
  who?: string;
  text: string;
}

const markStyle: Record<Mark, string> = {
  ok: "bg-ok-bg text-ok",
  up: "bg-up-bg text-up",
  down: "bg-down-bg text-down",
  ask: "bg-ask-bg text-ask",
  none: "text-muted",
};
const markIcon: Record<Mark, string> = { ok: "✓", up: "↑", down: "↓", ask: "؟", none: "" };

export function MarkPill({ mark, children }: { mark: Mark; children: ReactNode }) {
  if (mark === "none") return <span className="text-muted">{children}</span>;
  return (
    <span className={cx("inline-block rounded-md px-2 py-[3px] font-semibold", markStyle[mark])}>
      {markIcon[mark]} {children}
    </span>
  );
}

/**
 * The comparison screen from the team design: one class at a time, offer cards with a pick
 * button, a requirement-by-requirement table, other differences, notes and a summary.
 * Data comes from adapters (platform quotes or AI-extracted real quotations).
 */
export function ComparisonBoard({
  title = "مقارنة العروض",
  sub,
  headline,
  headlineDanger,
  banner,
  offers,
  classes,
  otherDiffs,
  notes,
  summaryTitle,
  summaryAction,
  canPick,
  onConfirmPick,
  onUnpick,
  pickNote = "نبلّغ الشركة بعد ما تأكدون.",
  actions,
  pageLabel = "ص",
}: {
  title?: string;
  sub?: ReactNode;
  headline?: string;
  headlineDanger?: boolean;
  banner?: ReactNode;
  offers: BoardOffer[];
  classes: BoardClass[];
  otherDiffs: (classKey: string) => BoardNote[];
  notes: BoardNote[];
  summaryTitle?: (cls: BoardClass) => string;
  summaryAction?: ReactNode;
  canPick: boolean;
  onConfirmPick?: (classKey: string, offerId: string) => Promise<void> | void;
  onUnpick?: (classKey: string) => Promise<void> | void;
  pickNote?: string;
  actions?: ReactNode;
  pageLabel?: string;
}) {
  const [active, setActive] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cls = classes[Math.min(active, classes.length - 1)];
  if (!cls) return null;
  const picked = cls.pickedOfferId ?? null;
  const pendingOffer = offers.find((o) => o.id === pending);
  const diffs = otherDiffs(cls.key);

  async function confirm() {
    if (!pending || !onConfirmPick) return;
    setBusy(true);
    try {
      await onConfirmPick(cls.key, pending);
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold leading-tight">{title}</h1>
          <div className="mt-1.5 text-base text-muted">{sub}</div>
        </div>
        <div role="tablist" className="no-print flex flex-wrap gap-1.5 rounded-[10px] border border-line bg-white p-1">
          {classes.map((c, i) => (
            <button key={c.key} type="button" onClick={() => { setActive(i); setPending(null); }}
              className={cx("rounded-lg px-4 py-2 text-[15px]", i === active ? "bg-brand font-bold text-white" : "text-muted hover:bg-canvas")}>
              {c.label} · {c.members}
            </button>
          ))}
        </div>
      </div>

      {banner}

      {headline && (
        <div className={cx("flex items-start gap-3 rounded-xl border px-5 py-4", headlineDanger ? "border-red-200 bg-down-bg text-down" : "border-mint-line bg-mint-soft text-brand-dark")}>
          {headlineDanger ? <AlertTriangle className="mt-0.5 shrink-0" size={20} /> : <CheckCircle2 className="mt-0.5 shrink-0" size={20} />}
          <div className="font-semibold leading-relaxed">{headline}</div>
        </div>
      )}

      {/* Offer cards for the active class */}
      <section className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(offers.length, 4)}, minmax(0, 1fr))` }}>
        {offers.map((o) => {
          const price = cls.prices[o.id];
          const isPicked = picked === o.id;
          const isPending = pending === o.id;
          return (
            <div key={o.id} className={cx("flex flex-col gap-2 rounded-[14px] border-2 bg-white p-5",
              isPicked || isPending ? "border-brand" : o.danger ? "border-red-200" : o.recommended ? "border-mint-line" : "border-line")}>
              <div className="flex flex-wrap gap-1">
                {o.tags.map((t) => (
                  <span key={t.label} className={cx("rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    t.tone === "red" ? "bg-down-bg text-down" : t.tone === "amber" ? "bg-ask-bg text-ask" : t.tone === "green" ? "bg-ok-bg text-ok" : "bg-canvas text-muted")}>
                    {t.label}
                  </span>
                ))}
              </div>
              <div>
                <div className="text-lg font-bold">{o.name}</div>
                {o.fullName && <div className="truncate text-xs text-muted" title={o.fullName}>{o.fullName}</div>}
              </div>
              <div className="text-[28px] font-bold leading-none">{money(price?.perPerson == null ? null : Math.round(price.perPerson))}</div>
              <div className="text-[13px] text-muted">ريال للشخص في فئة {cls.label} · بدون ضريبة</div>
              {cls.cardNotes[o.id] && <div className="text-sm text-ink-soft">{cls.cardNotes[o.id]}</div>}
              <div className="mt-auto pt-2">
                {isPicked ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-brand px-3.5 py-2.5 font-bold text-white">
                    <span>✓ اخترتم هذا العرض</span>
                    {canPick && onUnpick && <button className="text-xs font-semibold text-white/80 hover:text-white" onClick={() => onUnpick(cls.key)}>إلغاء</button>}
                  </div>
                ) : canPick ? (
                  <button type="button" onClick={() => setPending(o.id)}
                    className={cx("w-full rounded-lg border px-3.5 py-2.5 font-bold", isPending ? "border-brand bg-mint text-brand-dark" : "border-brand bg-white text-brand-dark hover:bg-mint-soft")}>
                    {isPending ? "✓ محدد، أكّدوا تحت" : "اختيار هذا العرض"}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>

      {/* Requirement-by-requirement table */}
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-[15px]">
          <thead>
            <tr className="border-b border-line bg-canvas text-right">
              <th className="w-64 px-4 py-3 font-semibold text-ink-soft">المنفعة · طلبكم</th>
              {offers.map((o) => (
                <th key={o.id} className="px-4 py-3 font-bold">
                  {o.name} {cls.theirName[o.id] && <span className="text-sm font-normal text-muted">· <span dir="ltr">{cls.theirName[o.id]}</span></span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-divider align-top">
              <td className="px-4 py-3"><strong>السعر للشخص</strong><div className="text-[13px] text-muted">إجمالي الفئة بدون ضريبة</div></td>
              {offers.map((o) => {
                const p = cls.prices[o.id];
                return (
                  <td key={o.id} className="px-4 py-3">
                    <strong>{money(p?.perPerson == null ? null : Math.round(p.perPerson))}</strong>
                    <div className="text-[13px] text-muted">
                      {money(p?.classTotal == null ? null : Math.round(p.classTotal))}
                      {p?.note && <> · <span className="font-semibold text-ask">{p.note}</span></>}
                    </div>
                  </td>
                );
              })}
            </tr>
            {cls.rows.map((r, i) => (
              <tr key={r.label + i} className="border-b border-divider align-top">
                <td className={cx("px-4 py-3", r.child && "pr-8 text-[14px]")}>
                  {r.child ? <span className="text-ink-soft">{r.label}</span> : <strong>{r.label}</strong>}
                  {r.required && <div className="text-[13px] text-muted">{r.required}</div>}
                </td>
                {offers.map((o) => {
                  const c = r.cells[o.id];
                  return (
                    <td key={o.id} className="px-4 py-3" title={c?.source ? `${pageLabel} ${c.page ?? "؟"}: ${c.source}` : undefined}>
                      {c ? (
                        <>
                          <MarkPill mark={c.mark}>{c.text}</MarkPill>
                          {c.page != null && <span className="mr-1.5 text-[13px] font-semibold text-brand">{pageLabel} {c.page}</span>}
                          {c.sub && <div className="mt-1 text-[13px] text-muted">{c.sub}</div>}
                        </>
                      ) : <span className="text-line-strong">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap gap-4 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span><MarkPill mark="ok">يحقق طلبكم</MarkPill></span>
          <span><MarkPill mark="up">أعلى من طلبكم</MarkPill></span>
          <span><MarkPill mark="down">أقل من طلبكم</MarkPill></span>
          <span><MarkPill mark="ask">يحتاج تأكيد</MarkPill></span>
          <span className="self-center">{pageLabel} = الصفحة في ملف العرض</span>
        </div>
      </Card>

      <section className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-lg font-bold">فروقات أخرى</h2>
          {diffs.length === 0 && <div className="text-sm text-muted">ما فيه فروقات أخرى في هذي الفئة.</div>}
          {diffs.map((d, i) => (
            <div key={i} className="text-[15px] leading-relaxed">
              {d.who && <span className={cx("font-bold", d.mark === "down" ? "text-down" : d.mark === "up" ? "text-up" : d.mark === "ask" ? "text-ask" : "text-ink")}>{markIcon[d.mark ?? "none"]} {d.who}:</span>} {d.text}
            </div>
          ))}
        </Card>
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-lg font-bold">ملاحظات</h2>
          {notes.length === 0 && <div className="text-sm text-muted">—</div>}
          {notes.map((n, i) => (
            <div key={i} className="text-[15px] leading-relaxed">{n.who && <strong>{n.who}: </strong>}{n.text}</div>
          ))}
        </Card>
      </section>

      <Card className="border-[#A9BEF5] bg-[#F5F8FF]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AiTag />
            <h2 className="text-lg font-bold text-up">{summaryTitle ? summaryTitle(cls) : `ملخص الفروقات لفئة ${cls.label}`}</h2>
          </div>
          {summaryAction}
        </div>
        <ul className="list-disc space-y-1.5 pr-5 text-[15px] leading-relaxed text-[#1E293B]">
          {cls.summary.map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      </Card>

      {pendingOffer && (
        <div className="no-print sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border-2 border-brand bg-white px-5 py-4 shadow-lg">
          <div><strong>اخترتم {pendingOffer.name}</strong> لفئة {cls.label}. {pickNote}</div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setPending(null)}>تراجع</Button>
            <Button disabled={busy} onClick={confirm}>تأكيد الاختيار</Button>
          </div>
        </div>
      )}

      <div className="no-print flex flex-wrap justify-end gap-3">
        {actions}
        <Button variant="secondary" onClick={() => window.print()}><Printer size={16} /> تصدير التقرير</Button>
      </div>
    </>
  );
}
