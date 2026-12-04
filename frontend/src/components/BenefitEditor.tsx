"use client";

import type { Benefits, RoomType } from "@/lib/types";
import { roomLabels } from "@/lib/format";
import { Field, Input, Select, cx } from "./ui";

type NumKey = "annualLimit" | "dentalLimit" | "opticalLimit" | "maternityLimit" | "opCopayPercent" | "opCopayCap" | "pharmacyCopayPercent";
type BoolKey = "chronicCovered" | "preexistingCovered" | "worldwideEmergency";

const numeric: { key: NumKey; label: string; unit: string }[] = [
  { key: "annualLimit", label: "الحد السنوي للعضو", unit: "ريال" },
  { key: "dentalLimit", label: "حد الأسنان", unit: "ريال" },
  { key: "opticalLimit", label: "حد النظارات", unit: "ريال" },
  { key: "maternityLimit", label: "حد الولادة", unit: "ريال" },
  { key: "opCopayPercent", label: "نسبة التحمل - العيادات", unit: "%" },
  { key: "opCopayCap", label: "سقف التحمل للزيارة", unit: "ريال" },
  { key: "pharmacyCopayPercent", label: "نسبة التحمل - الأدوية", unit: "%" },
];

const flags: { key: BoolKey; label: string }[] = [
  { key: "chronicCovered", label: "الأمراض المزمنة" },
  { key: "preexistingCovered", label: "الأمراض السابقة" },
  { key: "worldwideEmergency", label: "الطوارئ خارج المملكة" },
];

/** Edits one benefit set. When `reference` is given, fields that fall short of it are highlighted. */
export function BenefitEditor({
  value,
  onChange,
  reference,
}: {
  value: Benefits;
  onChange: (b: Benefits) => void;
  reference?: Benefits;
}) {
  const worse = (key: NumKey | "roomType" | BoolKey): boolean => {
    if (!reference) return false;
    const want = reference[key];
    const got = value[key];
    if (want == null) return false;
    if (key === "roomType") {
      const order: RoomType[] = ["WARD", "SHARED", "SEMI_PRIVATE", "PRIVATE", "SUITE"];
      return got == null || order.indexOf(got as RoomType) < order.indexOf(want as RoomType);
    }
    if (typeof want === "boolean") return want && got !== true;
    if (got == null) return true;
    const lowerIsBetter = key.toLowerCase().includes("copay");
    return lowerIsBetter ? (got as number) > (want as number) : (got as number) < (want as number);
  };
  const ring = (bad: boolean) => cx(bad && "border-red-400 bg-red-50");

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="نوع الغرفة">
        <Select
          className={ring(worse("roomType"))}
          value={value.roomType ?? ""}
          onChange={(e) => onChange({ ...value, roomType: (e.target.value || null) as RoomType | null })}
        >
          {(Object.keys(roomLabels) as RoomType[]).map((r) => (
            <option key={r} value={r}>{roomLabels[r]}</option>
          ))}
        </Select>
      </Field>
      {numeric.map(({ key, label, unit }) => (
        <Field key={key} label={`${label} (${unit})`} hint={reference && reference[key] != null ? `المطلوب: ${reference[key]?.toLocaleString("en-US")}` : undefined}>
          <Input
            type="number"
            min={0}
            dir="ltr"
            className={ring(worse(key))}
            value={value[key] ?? ""}
            onChange={(e) => onChange({ ...value, [key]: e.target.value === "" ? null : Number(e.target.value) })}
          />
        </Field>
      ))}
      <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-3">
        {flags.map(({ key, label }) => (
          <label
            key={key}
            className={cx(
              "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm",
              value[key] ? "border-brand bg-mint" : "border-slate-300 bg-white",
              worse(key) && "border-red-400 bg-red-50",
            )}
          >
            <input type="checkbox" className="accent-brand" checked={!!value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.checked })} />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}
