"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, Building2, FilePlus2, FileText, Landmark, LogOut, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { roleLabels } from "@/lib/format";
import { Logo } from "./Logo";
import { Spinner, cx } from "./ui";

const links = {
  CLIENT: [
    { href: "/client", label: "طلباتي", icon: FileText },
    { href: "/client/rfqs/new", label: "طلب جديد", icon: FilePlus2 },
    { href: "/client/real", label: "عروض حقيقية", icon: Sparkles },
    { href: "/insights", label: "مؤشرات السوق", icon: BarChart3 },
  ],
  BROKER: [
    { href: "/client", label: "طلبات العملاء", icon: FileText },
    { href: "/client/rfqs/new", label: "طلب جديد", icon: FilePlus2 },
    { href: "/client/real", label: "عروض حقيقية", icon: Sparkles },
    { href: "/insights", label: "مؤشرات السوق", icon: BarChart3 },
  ],
  INSURER: [
    { href: "/insurer", label: "الطلبات المفتوحة", icon: Building2 },
    { href: "/insurer/quotes", label: "عروضي", icon: FileText },
    { href: "/insights", label: "مستوى المنافع في السوق", icon: BarChart3 },
  ],
  REGULATOR: [
    { href: "/regulator", label: "لوحة الهيئة", icon: Landmark },
    { href: "/insights", label: "مؤشرات السوق", icon: BarChart3 },
  ],
} as const;

const portal = { CLIENT: "بوابة الشركات", BROKER: "بوابة الوسطاء", INSURER: "بوابة شركات التأمين", REGULATOR: "هيئة التأمين" } as const;

export function Shell({ children, ready = true, badge }: { children: ReactNode; ready?: boolean; badge?: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const nav = user ? links[user.role] : [];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-8">
            <Logo sub={user ? portal[user.role] : undefined} />
            <nav className="flex flex-wrap items-center gap-1">
              {nav.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== "/client" && href !== "/insurer" && pathname.startsWith(href));
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cx(
                      "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold",
                      active ? "bg-mint text-brand-dark" : "text-muted hover:bg-canvas hover:text-ink",
                    )}
                  >
                    <Icon size={16} />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>
          {user && (
            <div className="flex items-center gap-3">
              {badge}
              <div className="text-sm leading-tight">
                <div className="font-semibold text-ink">{user.companyName ?? user.insurerName ?? "هيئة التأمين"}</div>
                <div className="text-[13px] text-muted">{user.fullName} · {roleLabels[user.role]}</div>
              </div>
              <button onClick={logout} title="تسجيل الخروج" className="rounded-lg p-2 text-muted hover:bg-canvas">
                <LogOut size={18} />
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 pb-12 pt-8">{ready ? children : <Spinner />}</main>
      <footer className="no-print border-t border-line bg-white py-4 text-center text-xs text-muted">
        قارن · نموذج أولي لهاكاثون التأمين 2026 · شركات التأمين والعملاء في هذا العرض بيانات تجريبية
      </footer>
    </div>
  );
}

export function PageHeader({ title, sub, actions, eyebrow }: { title: string; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="mb-1 text-sm font-semibold text-brand">{eyebrow}</div>}
        <h1 className="text-[30px] font-bold leading-tight text-ink">{title}</h1>
        {sub && <div className="mt-1.5 text-base text-muted">{sub}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
