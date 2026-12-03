/** Single-series horizontal bars: one hue, value label at the bar end, native tooltip on hover. */
export function BarList({ rows, unit = "" }: { rows: { label: string; sub?: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label} className="group" title={`${r.label}: ${r.value.toLocaleString("en-US")}${unit}`}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="text-slate-700">{r.label}{r.sub && <span className="mr-1 text-xs text-slate-400">· {r.sub}</span>}</span>
            <span className="font-semibold text-slate-800">{r.value.toLocaleString("en-US")}{unit}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand transition-all group-hover:bg-ink" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
