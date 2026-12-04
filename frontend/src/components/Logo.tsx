import Link from "next/link";

export function Logo({ light = false, sub }: { light?: boolean; sub?: string }) {
  return (
    <Link href="/" className="flex items-center gap-3" style={{ color: "inherit" }}>
      <span className={`grid h-10 w-10 place-items-center rounded-[10px] text-xl font-bold ${light ? "bg-white text-brand" : "bg-brand text-white"}`}>
        ق
      </span>
      <span className="leading-tight">
        <span className={`block text-xl font-bold ${light ? "text-white" : "text-ink"}`}>قارن</span>
        {sub && <span className={`block text-[13px] ${light ? "text-white/80" : "text-muted"}`}>{sub}</span>}
      </span>
    </Link>
  );
}
