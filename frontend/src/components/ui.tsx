import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[14px] border border-line bg-white p-6", className)}>{children}</section>;
}

/** Section title as in the design: "1. بيانات الشركة". */
export function SectionTitle({ n, children, aside }: { n?: number; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold text-ink">{n != null && `${n}. `}{children}</h2>
      {aside}
    </div>
  );
}

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dark";
export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: "bg-brand text-white font-bold hover:bg-brand-dark",
    dark: "bg-ink text-white hover:bg-ink-soft",
    secondary: "bg-white text-ink-soft border border-line-strong hover:bg-canvas",
    outline: "bg-white text-brand-dark border border-brand hover:bg-mint-soft font-bold",
    ghost: "text-brand-dark hover:bg-mint",
    danger: "bg-danger text-white hover:bg-red-800",
  };
  return (
    <button
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-[15px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        styles[variant],
        className,
      )}
    />
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" | "teal" | "ai" }) {
  const tones = {
    slate: "bg-gray-bg text-gray",
    green: "bg-ok-bg text-ok",
    red: "bg-down-bg text-down",
    amber: "bg-ask-bg text-ask",
    blue: "bg-up-bg text-up",
    teal: "bg-mint text-brand-dark",
    ai: "bg-ai text-white rounded-md",
  };
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-[11px] py-[3px] text-[13px] font-semibold", tones[tone])}>{children}</span>;
}

/** The blue "AI" tag from the design. */
export function AiTag({ label = "AI" }: { label?: string }) {
  return <span className="rounded-md bg-ai px-2 py-0.5 text-xs font-bold text-white">{label}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, props.className)} />;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "dark" }) {
  return (
    <div className={cx("rounded-xl p-4", tone === "dark" ? "bg-brand text-white" : "border border-line bg-white")}>
      <div className={cx("text-[13px]", tone === "dark" ? "text-white/80" : "text-muted")}>{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {sub && <div className={cx("mt-1 text-xs", tone === "dark" ? "text-white/70" : "text-muted")}>{sub}</div>}
    </div>
  );
}

export function Alert({ children, tone = "red" }: { children: ReactNode; tone?: "red" | "amber" | "green" | "blue" }) {
  const tones = {
    red: "border-red-200 bg-down-bg text-down",
    amber: "border-note-line bg-ask-bg text-note-text",
    green: "border-mint-line bg-mint-soft text-brand-dark",
    blue: "border-[#A9BEF5] bg-[#F5F8FF] text-up",
  };
  return <div className={cx("rounded-xl border px-4 py-3 text-sm leading-relaxed", tones[tone])}>{children}</div>;
}

/** The design's step chips: done (filled), current (outlined), upcoming (muted). */
export function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap gap-2">
      {steps.map((s, i) => (
        <li
          key={s}
          className={cx(
            "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm",
            i < current && "bg-brand font-semibold text-white",
            i === current && "border-2 border-brand bg-white py-1.5 font-semibold text-brand-dark",
            i > current && "border border-line-strong bg-white py-[7px] text-muted",
          )}
        >
          <span>{i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

export function Spinner({ label = "جاري التحميل..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
      {label}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-dashed border-line-strong bg-white p-10 text-center">
      <div className="font-semibold text-ink">{title}</div>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export { cx };
