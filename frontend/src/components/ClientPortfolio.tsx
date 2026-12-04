"use client";

import { AlertTriangle, TrendingDown, TrendingUp } from "lucide-react";
import { money } from "@/lib/format";
import { AiTag, Card, SectionTitle, cx } from "./ui";

/**
 * Insurer view of its own clients' policy performance (clients shown anonymously).
 * Demo portfolio; in production it is built from the claims data of policies won on the platform.
 */
const CLIENTS = [
  { code: "C-1042", sector: "المقاولات والإنشاءات", region: "الرياض", members: 298, premium: 4_870_000, loss: [69, 82, 80], renewal: "2027-01-01" },
  { code: "C-1187", sector: "الصناعات الغذائية", region: "الدمام", members: 335, premium: 3_960_000, loss: [74, 71, 66], renewal: "2027-02-01" },
  { code: "C-1203", sector: "التجزئة", region: "جدة", members: 612, premium: 6_240_000, loss: [88, 93, 97], renewal: "2027-03-15" },
  { code: "C-1255", sector: "التقنية", region: "الرياض", members: 141, premium: 2_380_000, loss: [58, 61, 63], renewal: "2027-04-01" },
  { code: "C-1310", sector: "النقل والخدمات اللوجستية", region: "الشرقية", members: 420, premium: 3_510_000, loss: [79, 76, 74], renewal: "2027-06-01" },
];
const TARGET = 75;

export function ClientPortfolio() {
  const members = CLIENTS.reduce((s, c) => s + c.members, 0);
  const premium = CLIENTS.reduce((s, c) => s + c.premium, 0);
  const claims = CLIENTS.reduce((s, c) => s + (c.premium * c.loss[2]) / 100, 0);
  const portfolioLoss = Math.round((claims / premium) * 100);
  const atRisk = CLIENTS.filter((c) => c.loss[2] > TARGET);
  const maxLoss = 100;

  return (
    <>
      <section className="grid gap-3 sm:grid-cols-4">
        <Tile label="عملاء المحفظة" value={String(CLIENTS.length)} sub={`${money(members)} عضو`} />
        <Tile label="أقساط المحفظة" value={`${(premium / 1e6).toFixed(1)}M`} sub="ريال سنويًا" />
        <Tile label="نسبة الخسارة للمحفظة" value={`${portfolioLoss}%`} sub={`المستهدف ${TARGET}%`} strong />
        <Tile label="عملاء فوق المستهدف" value={String(atRisk.length)} sub="يحتاجون مراجعة عند التجديد" />
      </section>

      <Card>
        <SectionTitle aside={<AiTag label="من بيانات المطالبات" />}>نسبة الخسارة لكل عميل (2026)</SectionTitle>
        <div className="flex flex-col gap-3">
          {[...CLIENTS].sort((a, b) => b.loss[2] - a.loss[2]).map((c) => (
            <div key={c.code} className="grid grid-cols-[150px_1fr_56px] items-center gap-3 text-sm" title={`${c.code}: ${c.loss.join("% ← ")}%`}>
              <span><b>{c.code}</b> <span className="text-muted">· {c.sector}</span></span>
              <div className="relative h-3 rounded-full bg-canvas">
                <div className={cx("h-3 rounded-full", c.loss[2] > TARGET ? "bg-amber" : "bg-brand")} style={{ width: `${(c.loss[2] / maxLoss) * 100}%` }} />
                <span className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ right: `${TARGET}%` }} />
              </div>
              <span className="text-left font-bold">{c.loss[2]}%</span>
            </div>
          ))}
          <div className="flex items-center gap-2 text-[13px] text-muted"><span className="inline-block h-3 w-0.5 bg-ink" /> المستهدف {TARGET}%</div>
        </div>
      </Card>

      <Card>
        <SectionTitle>أداء العملاء</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[15px]">
            <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">العميل</th><th>المنطقة</th><th>الأعضاء</th><th>القسط</th><th>الخسارة 2024 ← 2026</th><th>الاتجاه</th><th>التجديد</th></tr></thead>
            <tbody className="text-center">
              {CLIENTS.map((c) => {
                const up = c.loss[2] > c.loss[1];
                return (
                  <tr key={c.code} className="border-b border-divider">
                    <td className="px-3 py-2.5 text-right"><b>{c.code}</b><div className="text-[13px] text-muted">{c.sector}</div></td>
                    <td>{c.region}</td>
                    <td>{c.members}</td>
                    <td>{money(c.premium)}</td>
                    <td>{c.loss.map((v) => `${v}%`).join(" ← ")}</td>
                    <td>
                      <span className={cx("inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold", up ? "bg-down-bg text-down" : "bg-ok-bg text-ok")}>
                        {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />} {up ? "يرتفع" : "يتحسن"}
                      </span>
                    </td>
                    <td>{c.renewal}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {atRisk.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-note-line bg-ask-bg px-5 py-4 text-note-text">
          <AlertTriangle size={20} className="mt-0.5 shrink-0 text-note-strong" />
          <div className="leading-7">
            <b>{atRisk.map((c) => c.code).join("، ")}</b> فوق نسبة الخسارة المستهدفة. راجعوا تسعير التجديد، أو اقترحوا برنامج إدارة أمراض مزمنة أو شبكة بديلة قبل موعد التجديد.
          </div>
        </div>
      )}
    </>
  );
}

function Tile({ label, value, sub, strong }: { label: string; value: string; sub: string; strong?: boolean }) {
  return (
    <div className={cx("rounded-[14px] p-4", strong ? "bg-brand text-white" : "border border-line bg-white")}>
      <div className={cx("text-[13px]", strong ? "text-white/80" : "text-muted")}>{label}</div>
      <div className="mt-1 text-2xl font-bold" dir="ltr" style={{ textAlign: "right" }}>{value}</div>
      <div className={cx("text-[12px]", strong ? "text-white/75" : "text-muted")}>{sub}</div>
    </div>
  );
}
