import Link from "next/link";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2">
      <span className={`grid h-9 w-9 place-items-center rounded-xl text-lg font-bold ${light ? "bg-white text-ink" : "bg-ink text-white"}`}>
        ق
      </span>
      <span className={`text-xl font-bold ${light ? "text-white" : "text-ink"}`}>قارِن</span>
    </Link>
  );
}
