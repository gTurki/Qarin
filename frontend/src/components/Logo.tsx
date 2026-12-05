import Link from "next/link";

/** Qarin mark: two offer cards side by side, the chosen one in front with a check. */
export function LogoMark({ size = 40, light = false }: { size?: number; light?: boolean }) {
  const bg = light ? "#FFFFFF" : "#0B6B6B";
  const fg = light ? "#0B6B6B" : "#FFFFFF";
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill={bg} />
      <rect x="8" y="12" width="11" height="17" rx="2.5" fill={fg} opacity="0.45" />
      <rect x="18" y="9" width="14" height="22" rx="3" fill={fg} />
      <path d="M21.5 20.5l3 3 5-6" fill="none" stroke={bg} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ light = false, sub }: { light?: boolean; sub?: string }) {
  return (
    <Link href="/" className="flex items-center gap-3" style={{ color: "inherit" }}>
      <LogoMark light={light} />
      <span className="leading-tight">
        <span className={`block text-xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>قارن</span>
        <span className={`block text-[12px] ${light ? "text-white/80" : "text-muted"}`}>{sub ?? "قارن عروض التأمين الصحي بوضوح"}</span>
      </span>
    </Link>
  );
}
