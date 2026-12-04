"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, Building2, FilePlus2, FileText, Landmark, LogOut, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { roleLabels } from "@/lib/format";
import { Logo } from "./Logo";
import { Spinner, cx } from "./ui";

const links = {
  CLIENT: [
    { href: "/client", label: "طلباتي", icon: FileText },
    { href: "/client/rfqs/new", label: "طلب جديد", icon: FilePlus2 },
    { href: "/client/real", label: "عروض حقيقية (AI)", icon: Sparkles },
    { href: "/insights", label: "مؤشرات السوق", icon: BarChart3 },
  ],
  BROKER: [
    { href: "/client", label: "طلبات العملاء", icon: FileText },
    { href: "/client/rfqs/new", label: "طلب جديد", icon: FilePlus2 },
    { href: "/client/real", label: "عروض حقيقية (AI)", icon: Sparkles },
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

export function Shell({ children, ready = true }: { children: ReactNode; ready?: boolean }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const nav = user ? links[user.role] : [];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
          <Logo />
          <nav className="flex flex-1 flex-wrap items-center gap-1">
            {nav.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || (href !== "/client" && href !== "/insurer" && pathname.startsWith(href));
              return (
                <Link
                  key={href}
                  href={href}
                  className={cx(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
                    active ? "bg-mint text-ink" : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <Icon size={16} />
                  {label}
                </Link>
              );
            })}
          </nav>
          {user && (
            <div className="flex items-center gap-3">
              <div className="hidden text-left text-xs leading-tight sm:block" dir="rtl">
                <div className="font-semibold text-ink">{user.fullName}</div>
                <div className="flex items-center gap-1 text-slate-500">
                  <ShieldCheck size={12} />
                  {roleLabels[user.role]} · {user.companyName ?? user.insurerName ?? "هيئة التأمين"}
                </div>
              </div>
              <button onClick={logout} title="تسجيل الخروج" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                <LogOut size={18} />
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{ready ? children : <Spinner />}</main>
      <footer className="no-print border-t border-slate-200 py-4 text-center text-xs text-slate-400">
        قارِن · نموذج أولي لبرمجان التأمين 2026 · شركات التأمين والعملاء في هذا العرض بيانات تجريبية
      </footer>
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        {sub && <div className="mt-1 text-sm text-slate-500">{sub}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
