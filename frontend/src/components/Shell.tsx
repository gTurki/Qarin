"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BarChart3, Building2, FileText, KeyRound, LayoutDashboard, LogOut, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { roleLabels } from "@/lib/format";
import { Logo } from "./Logo";
import { Spinner, cx } from "./ui";

const links = {
  CLIENT: [
    { href: "/client", label: "طلباتي", icon: FileText },
    { href: "/insights", label: "مؤشرات وثيقتكم", icon: BarChart3 },
  ],
  INSURER: [
    { href: "/insurer", label: "الطلبات المتاحة", icon: Building2 },
    { href: "/insurer/quotes", label: "متابعة عروضي", icon: FileText },
    { href: "/insights", label: "أداء العملاء", icon: BarChart3 },
  ],
  ADMIN: [
    { href: "/admin", label: "نظرة عامة", icon: LayoutDashboard },
    { href: "/admin/accounts", label: "الحسابات والجهات", icon: Users },
    { href: "/admin/requests", label: "كل الطلبات", icon: FileText },
    { href: "/admin/market", label: "مؤشرات السوق", icon: BarChart3 },
  ],
} as const;

const portal = { CLIENT: "بوابة الشركات", INSURER: "بوابة شركات التأمين", ADMIN: "إدارة المنصة" } as const;

export function Shell({ children, ready = true, badge }: { children: ReactNode; ready?: boolean; badge?: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const nav = user ? links[user.role] : [];
  // Accounts start with a temporary password from the admin: replace it before anything else.
  const mustChange = !!user?.mustChangePassword && pathname !== "/account/password";
  useEffect(() => {
    if (mustChange) router.replace("/account/password");
  }, [mustChange, router]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-8">
            <Logo sub={user ? portal[user.role] : undefined} />
            <nav className="flex flex-wrap items-center gap-1">
              {nav.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== "/client" && href !== "/insurer" && href !== "/admin" && pathname.startsWith(href));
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
              {(() => {
                const inner = (
                  <>
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-sm font-bold text-brand-dark">
                      {(user.companyName ?? user.insurerName ?? "ق").trim().charAt(0)}
                    </span>
                    <span className="text-sm leading-tight">
                      <span className="block font-semibold text-ink">{user.companyName ?? user.insurerName ?? "منصة قارن"}</span>
                      <span className="block text-[13px] text-muted">{user.fullName} · {roleLabels[user.role]}</span>
                    </span>
                  </>
                );
                return user.role === "CLIENT" ? (
                  <Link href="/client/profile" title="ملف الشركة" style={{ color: "inherit" }}
                    className={cx("flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-canvas", pathname === "/client/profile" && "bg-mint")}>
                    {inner}
                  </Link>
                ) : <div className="flex items-center gap-2">{inner}</div>;
              })()}
              <Link href="/account/password" title="تغيير كلمة المرور" className="rounded-lg p-2 text-muted hover:bg-canvas"><KeyRound size={18} /></Link>
              <button onClick={logout} title="تسجيل الخروج" className="rounded-lg p-2 text-muted hover:bg-canvas">
                <LogOut size={18} />
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 pb-12 pt-8">{ready && !mustChange ? children : <Spinner />}</main>
      <footer className="no-print border-t border-line bg-white py-4 text-center text-xs text-muted">
        قارن · برمجان هيئة التأمين 2026 · شركات التأمين والعملاء في هذا العرض بيانات تجريبية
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
