import type { MarketInsights } from "@/lib/types";
import { money } from "@/lib/format";
import { BarList } from "./BarList";
import { Card, Stat } from "./ui";

export function MarketPanels({ m }: { m: MarketInsights }) {
  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="طلبات منشورة" value={m.totalRfqs} sub={`${m.openRfqs} مفتوحة الآن`} />
        <Stat label="الأعضاء المشمولون" value={money(m.totalMembers)} sub={`${m.totalClasses} فئة منافع`} />
        <Stat label="متوسط حد الأسنان" value={`${money(m.avgDentalLimit)} ريال`} />
        <Stat label="متوسط حد النظارات" value={`${money(m.avgOpticalLimit)} ريال`} />
        <Stat label="متوسط حد الولادة" value={`${money(m.avgMaternityLimit)} ريال`} />
        <Stat label="متوسط نسبة التحمل" value={`${m.avgOpCopayPercent ?? "—"}%`} />
        <Stat label="تغطية الأمراض المزمنة" value={`${m.chronicCoveredPct}%`} sub="من فئات المنافع" />
        <Stat label="متوسط الحد السنوي" value={money(m.avgAnnualLimit)} tone="dark" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-bold text-ink">أكثر المستشفيات طلباً (عدد فئات المنافع)</h2>
          <BarList rows={m.topHospitals.map((h) => ({ label: h.nameAr, sub: h.city, value: h.requests }))} />
        </Card>
        <Card>
          <h2 className="mb-4 font-bold text-ink">توزيع نوع الغرفة المطلوب (عدد الفئات)</h2>
          <BarList rows={Object.entries(m.roomTypeShare).map(([label, value]) => ({ label, value }))} />
        </Card>
      </div>
    </>
  );
}
