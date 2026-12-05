"use client";

import { Activity, HeartPulse, Lightbulb, TrendingDown, TrendingUp, Users } from "lucide-react";
import { money } from "@/lib/format";
import { AiTag, Card, SectionTitle, cx } from "./ui";

/**
 * Policy performance for the client's current policy, built from its claims-experience report.
 * Demo figures for شركة مسار (298 members, current insurer النخيل); the production version reads them from the uploaded report.
 */
const D = {
  insurer: "النخيل للتأمين",
  period: "1 يناير – 30 نوفمبر 2026",
  members: 298,
  premium: 4_870_000,
  claims: 3_912_400,
  lossRatio: 80,
  lossTrend: [{ y: "2024", v: 69 }, { y: "2025", v: 82 }, { y: "2026", v: 80 }],
  targetLoss: 75,
  marketLoss: 77,
  claimsCount: 6_240,
  utilisation: 78,
  monthly: [262, 301, 318, 295, 344, 371, 352, 330, 389, 402, 548].map((v, i) => ({ m: ["ينا", "فبر", "مار", "أبر", "ماي", "يون", "يول", "أغس", "سبت", "أكت", "نوف"][i], v: v * 1000 })),
  categories: [
    { k: "العيادات الخارجية", v: 41 },
    { k: "التنويم", v: 27 },
    { k: "الأدوية", v: 16 },
    { k: "الولادة", v: 7 },
    { k: "الأسنان", v: 5 },
    { k: "النظارات", v: 4 },
  ],
  providers: [
    { k: "مستشفى د. سليمان الحبيب - العليا", v: 912_000, n: 1_180 },
    { k: "مستشفى المملكة", v: 604_000, n: 744 },
    { k: "المستشفى السعودي الألماني - الرياض", v: 488_000, n: 690 },
    { k: "مستشفى دله - النخيل", v: 401_000, n: 815 },
    { k: "مستشفى المواساة - الرياض", v: 356_000, n: 602 },
  ],
  classes: [
    { k: "الإدارة (A)", members: 64, perMember: 16_900, loss: 71 },
    { k: "الموظفون (B)", members: 234, perMember: 12_100, loss: 84 },
  ],
};

export function PolicyDashboard() {
  const perMember = Math.round(D.claims / D.members);
  const maxMonth = Math.max(...D.monthly.map((m) => m.v));
  const maxProv = Math.max(...D.providers.map((p) => p.v));

  return (
    <>
      {/* Hero */}
      <section className="overflow-hidden rounded-[18px] bg-gradient-to-l from-brand to-brand-dark p-7 text-white">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-white/80"><AiTag label="مستخرج من تقرير المطالبات" /> {D.insurer} · {D.period}</div>
            <div className="text-[15px] text-white/85">نسبة الخسارة (المطالبات ÷ القسط)</div>
            <div className="flex items-end gap-3">
              <span className="text-6xl font-bold leading-none">{D.lossRatio}%</span>
              <span className="mb-1 flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-sm"><TrendingDown size={15} /> 2 نقطة عن 2025</span>
            </div>
            <div className="mt-2 max-w-md text-sm leading-6 text-white/85">
              أعلى من الحد الذي تستهدفه شركات التأمين ({D.targetLoss}%) ومن متوسط قطاع المقاولات ({D.marketLoss}%). يُتوقع ارتفاع سعر التجديد ما لم يطرأ تغيير.
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <HeroStat label="القسط المدفوع" value={`${(D.premium / 1e6).toFixed(2)}M`} unit="ريال" />
            <HeroStat label="المطالبات المدفوعة" value={`${(D.claims / 1e6).toFixed(2)}M`} unit="ريال" />
            <HeroStat label="تكلفة العضو" value={money(perMember)} unit="ريال / سنة" />
            <HeroStat label="نسبة الاستخدام" value={`${D.utilisation}%`} unit="من الأعضاء راجعوا" />
          </div>
        </div>
      </section>

      {/* Renewal outlook */}
      <section className="grid gap-4 md:grid-cols-3">
        <Insight icon={<TrendingUp size={20} />} tone="amber" title="توقع سعر التجديد" big="+6% إلى +9%"
          text="مبني على نسبة الخسارة 80% وتضخم التكاليف الطبية. وتوضّح العروض على قارن الفرق الفعلي." />
        <Insight icon={<Lightbulb size={20} />} tone="green" title="فرصة توفير" big="≈ 310 ألف ريال"
          text="31% من مطالبات العيادات في مستشفى واحد بأعلى تكلفة للزيارة، واعتماد شبكة تضم بدائل بالمستوى نفسه يخفّض التكلفة." />
        <Insight icon={<HeartPulse size={20} />} tone="blue" title="الأمراض المزمنة" big="18% من الأعضاء"
          text="يمثّلون 44% من المطالبات، ويسهم برنامج لإدارة الأمراض المزمنة من شركة التأمين في خفض المطالبات المستقبلية." />
      </section>

      <section className="grid gap-4 lg:grid-cols-5">
        {/* Monthly claims */}
        <Card className="lg:col-span-3">
          <SectionTitle aside={<span className="text-[13px] text-muted">ريال · 2026</span>}>المطالبات الشهرية</SectionTitle>
          <div className="flex h-52 items-end gap-2" role="img" aria-label="المطالبات الشهرية 2026">
            {D.monthly.map((m, i) => {
              const last = i === D.monthly.length - 1;
              return (
                <div key={m.m} className="group flex flex-1 flex-col items-center gap-1.5" title={`${m.m}: ${money(m.v)} ريال`}>
                  <span className={cx("text-[11px] text-muted", !last && "opacity-0 group-hover:opacity-100")}>{Math.round(m.v / 1000)}k</span>
                  <div className={cx("w-full rounded-t-[4px]", last ? "bg-amber" : "bg-brand/80 group-hover:bg-brand")} style={{ height: `${(m.v / maxMonth) * 170}px` }} />
                  <span className="text-[11px] text-muted">{m.m}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 text-[13px] text-muted">سجّل شهر نوفمبر أعلى قيمة (548 ألفًا) بسبب 3 حالات تنويم كبيرة، وتكرارها في السنة القادمة يرفع نسبة الخسارة.</div>
        </Card>

        {/* Loss ratio trend */}
        <Card className="lg:col-span-2">
          <SectionTitle>نسبة الخسارة عبر السنوات</SectionTitle>
          <div className="flex flex-col gap-4">
            {D.lossTrend.map((t) => (
              <div key={t.y}>
                <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{t.y}</span><span className="font-bold">{t.v}%</span></div>
                <div className="relative h-3 rounded-full bg-canvas">
                  <div className={cx("h-3 rounded-full", t.v > D.targetLoss ? "bg-amber" : "bg-brand")} style={{ width: `${t.v}%` }} />
                  <span className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ right: `${D.targetLoss}%` }} title={`المستهدف ${D.targetLoss}%`} />
                </div>
              </div>
            ))}
            <div className="flex items-center gap-2 text-[13px] text-muted"><span className="inline-block h-3 w-0.5 bg-ink" /> الحد المستهدف عند شركات التأمين {D.targetLoss}%</div>
          </div>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {/* By category */}
        <Card>
          <SectionTitle>أين تتركز المطالبات؟</SectionTitle>
          <div className="flex flex-col gap-3">
            {D.categories.map((c) => (
              <div key={c.k} className="grid grid-cols-[130px_1fr_48px] items-center gap-3 text-sm" title={`${c.k}: ${c.v}% · ${money(Math.round((D.claims * c.v) / 100))} ريال`}>
                <span>{c.k}</span>
                <div className="h-2.5 rounded-full bg-canvas"><div className="h-2.5 rounded-full bg-brand" style={{ width: `${(c.v / 41) * 100}%` }} /></div>
                <span className="text-left font-semibold">{c.v}%</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Providers */}
        <Card>
          <SectionTitle>أعلى 5 مقدمي خدمة</SectionTitle>
          <div className="flex flex-col gap-3">
            {D.providers.map((p) => (
              <div key={p.k} className="text-sm" title={`${p.n} زيارة · متوسط ${money(Math.round(p.v / p.n))} ريال`}>
                <div className="mb-1 flex justify-between gap-2"><span>{p.k}</span><span className="font-semibold">{money(p.v)}</span></div>
                <div className="h-2 rounded-full bg-canvas"><div className="h-2 rounded-full bg-brand/80" style={{ width: `${(p.v / maxProv) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        <Kpi icon={<Activity size={18} />} label="عدد المطالبات" value={money(D.claimsCount)} sub={`${(D.claimsCount / D.members).toFixed(1)} لكل عضو`} />
        <Kpi icon={<Users size={18} />} label="متوسط المطالبة" value={`${money(Math.round(D.claims / D.claimsCount))} ريال`} sub="متوسط القطاع 590 ريال" />
        <Kpi icon={<HeartPulse size={18} />} label="أعلى 12 عضو تكلفة" value="31%" sub="من إجمالي المطالبات" />
        <Kpi icon={<TrendingUp size={18} />} label="تضخم التكلفة الطبية" value="+7.5%" sub="متوقع في 2027" />
      </section>

      <Card>
        <SectionTitle>الأداء حسب الفئة</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-[15px]">
            <thead><tr className="bg-canvas text-ink-soft"><th className="px-3 py-2 text-right">الفئة</th><th>الأعضاء</th><th>المطالبات للعضو</th><th>نسبة الخسارة</th></tr></thead>
            <tbody className="text-center">
              {D.classes.map((c) => (
                <tr key={c.k} className="border-b border-divider">
                  <td className="px-3 py-2.5 text-right font-semibold">{c.k}</td>
                  <td>{c.members}</td>
                  <td>{money(c.perMember)} ريال</td>
                  <td><span className={cx("rounded-md px-2 py-0.5 font-semibold", c.loss > D.targetLoss ? "bg-ask-bg text-ask" : "bg-ok-bg text-ok")}>{c.loss}%</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function HeroStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-xl bg-white/10 px-4 py-3">
      <div className="text-[12px] text-white/75">{label}</div>
      <div className="text-2xl font-bold" dir="ltr">{value}</div>
      <div className="text-[11px] text-white/70">{unit}</div>
    </div>
  );
}

function Insight({ icon, title, big, text, tone }: { icon: React.ReactNode; title: string; big: string; text: string; tone: "amber" | "green" | "blue" }) {
  const t = { amber: "bg-ask-bg text-ask", green: "bg-ok-bg text-ok", blue: "bg-up-bg text-up" }[tone];
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center gap-2"><span className={cx("grid h-9 w-9 place-items-center rounded-lg", t)}>{icon}</span><span className="font-bold">{title}</span></div>
      <div className="text-2xl font-bold" dir="auto">{big}</div>
      <div className="text-sm leading-6 text-muted">{text}</div>
    </Card>
  );
}

function Kpi({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <div className="flex items-center gap-2 text-[13px] text-muted"><span className="text-brand">{icon}</span>{label}</div>
      <div className="mt-1 text-xl font-bold">{value}</div>
      <div className="text-[12px] text-muted">{sub}</div>
    </div>
  );
}
