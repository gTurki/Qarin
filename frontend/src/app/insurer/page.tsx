"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { sizeOf, timeLeft, useInsurerCounts, useNow } from "@/lib/insurer";
import type { Rfq } from "@/lib/types";
import { PageHeader, Shell } from "@/components/Shell";
import { Alert, Button, Card, Select, Spinner, cx } from "@/components/ui";

/** Open requests this insurer has not committed to. Pricing is optional; committed requests move to tracking. */
export default function InsurerRequests() {
  const { ready } = useRequireRole(["INSURER"]);
  const counts = useInsurerCounts(ready);
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null);
  const [sector, setSector] = useState("all");
  const [city, setCity] = useState("all");
  const [type, setType] = useState<"all" | "renewal" | "new">("all");
  const now = useNow();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready) api<Rfq[]>("/insurer/rfqs").then((rs) => setRfqs(rs.filter((r) => !r.pricingStarted))).catch((e) => setError(e.message));
  }, [ready]);

  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  const sectors = uniq((rfqs ?? []).map((r) => r.sector));
  const cities = uniq((rfqs ?? []).map((r) => r.city));
  const shown = (rfqs ?? []).filter((r) => (sector === "all" || r.sector === sector) && (city === "all" || r.city === city)
    && (type === "all" || (type === "renewal") === r.renewal));

  return (
    <Shell ready={ready} counts={counts}>
      <PageHeader title="طلبات التسعير المتاحة" sub="اختاروا طلبًا لاستعراض ملخصه. أسماء الشركات مخفية، ولا تتاح ملفاتها إلا بعد الالتزام بالتسعير." />

      <div className="flex items-center gap-3.5 rounded-[14px] border border-mint-line bg-mint-soft px-[18px] py-3.5 text-sm text-ink-soft">
        <Lock size={22} className="shrink-0 text-brand" />
        التواصل يتم داخل المنصة فقط. بيانات التواصل في ملاحظات العميل تُحجب تلقائيًا، وتنكشف هوية العميل لكم فقط إذا اختار عرضكم.
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-2">
          {([["all", "كل الأنواع"], ["renewal", "تجديد"], ["new", "جديد"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setType(k)}
              className={cx("min-h-11 rounded-full border px-[15px] py-2 text-sm", type === k ? "border-ink bg-ink text-white" : "border-[#D5D2C8] bg-white text-ink-soft hover:border-brand")}>{l}</button>
          ))}
        </div>
        <Select aria-label="القطاع" value={sector} onChange={(e) => setSector(e.target.value)} className="!w-auto min-w-44">
          <option value="all">كل القطاعات</option>
          {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select aria-label="المدينة" value={city} onChange={(e) => setCity(e.target.value)} className="!w-auto min-w-44">
          <option value="all">كل المدن</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <span className="ms-auto text-sm text-muted">{shown.length} طلبات</span>
      </div>

      {error && <Alert>{error}</Alert>}
      {!rfqs && !error && <Spinner />}
      <div className="grid gap-[18px] [grid-template-columns:repeat(auto-fill,minmax(310px,1fr))]">
        {shown.map((r) => (
          <Card key={r.id} className="flex flex-col gap-3.5 !p-5 transition hover:border-brand">
            <div className="flex items-center justify-between gap-2.5">
              <span className="text-[17px] font-bold tracking-wide" dir="ltr">{r.reference}</span>
              <span className={cx("rounded-full px-[11px] py-[3px] text-[13px] font-semibold", r.renewal ? "bg-up-bg text-up" : "bg-gray-bg text-gray")}>{r.renewal ? "تجديد" : "جديد"}</span>
            </div>
            <div className="flex flex-col">
              <span className="font-semibold">{r.sector ?? "—"}</span>
              <span className="text-sm text-muted">{r.city} · {sizeOf(r.totalMembers)}</span>
            </div>
            <div className="flex gap-2.5">
              <Mini label="الموظفون" value={r.totalEmployees} />
              <Mini label="المؤمّن عليهم" value={r.totalMembers} />
              <Mini label="الفئات" value={r.classes.length} />
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2.5">
              <span className="flex flex-col text-[13px] text-muted"><span>آخر موعد لتقديم العروض</span><span>{timeLeft(r.deadline, now)}</span></span>
              <Link href={`/insurer/rfqs/${r.id}`}><Button>استعراض الطلب</Button></Link>
            </div>
          </Card>
        ))}
      </div>
      {rfqs && shown.length === 0 && (
        <Card className="text-center text-muted">{rfqs.length ? "لا توجد طلبات مطابقة للفلاتر الحالية." : "لا توجد طلبات متاحة حاليًا. تجدون الطلبات التي التزمتم بتسعيرها في صفحة «تتبع الطلبات»."}</Card>
      )}
    </Shell>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex-1 rounded-[10px] bg-[#F7F6F2] px-3 py-2.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-bold">{value.toLocaleString("en-US")}</div>
    </div>
  );
}
