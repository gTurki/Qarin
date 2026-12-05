"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BarChart3, Building2, FileText, KeyRound, LayoutDashboard, ListChecks, LogOut, UserRound, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { roleLabels } from "@/lib/format";
import type { Role } from "@/lib/types";
import { LogoMark } from "./Logo";
import { Spinner, cx } from "./ui";

type NavItem = { href: string; label: string; icon: typeof FileText; exact?: boolean };

const links: Record<Role, NavItem[]> = {
  CLIENT: [
    { href: "/client", label: "طلباتي", icon: FileText, exact: true },
    { href: "/insights", label: "مؤشرات وثيقتكم", icon: BarChart3 },
    { href: "/client/profile", label: "ملف الشركة", icon: Building2 },
  ],
  INSURER: [
    { href: "/insurer", label: "طلبات التسعير", icon: FileText, exact: true },
    { href: "/insurer/quotes", label: "تتبع الطلبات", icon: ListChecks },
    { href: "/insights", label: "أداء عملائي", icon: BarChart3 },
  ],
  ADMIN: [
    { href: "/admin", label: "نظرة عامة", icon: LayoutDashboard, exact: true },
    { href: "/admin/accounts", label: "الحسابات والجهات", icon: Users },
    { href: "/admin/requests", label: "كل الطلبات", icon: FileText },
    { href: "/admin/market", label: "مؤشرات السوق", icon: BarChart3 },
  ],
};

const portal: Record<Role, string> = { CLIENT: "بوابة الشركات", INSURER: "بوابة شركات التأمين", ADMIN: "إدارة المنصة" };

/** App frame from the team design: a sidebar with the portal's pages and the account card, and the page beside it. */
export function Shell({ children, ready = true, badge, counts }: {
  children: ReactNode; ready?: boolean; badge?: ReactNode; counts?: Partial<Record<string, number>>;
}) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const nav = user ? links[user.role] : [];
  // Accounts start with a temporary password from the admin: replace it before anything else.
  const mustChange = !!user?.mustChangePassword && pathname !== "/account/password";
  useEffect(() => {
    if (mustChange) router.replace("/account/password");
  }, [mustChange, router]);

  const org = user ? user.companyName ?? user.insurerName ?? "منصة قارن" : "";

  return (
    <div className="flex min-h-screen flex-col bg-canvas md:flex-row">
      {/* Phones: a compact top bar with the logo, account actions and a scrollable page menu. */}
      <header className="no-print sticky top-0 z-20 flex flex-col gap-2.5 border-b border-line bg-white px-4 pb-2.5 pt-3 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5" style={{ color: "inherit" }}>
            <LogoMark size={34} />
            <span className="flex flex-col leading-tight">
              <span className="text-[15px] font-bold">قارن</span>
              <span className="text-xs text-muted">{user ? org : "عروض التأمين الصحي بوضوح"}</span>
            </span>
          </Link>
          {user ? (
            <div className="flex gap-1">
              <Link href="/account/password" aria-label="تغيير كلمة المرور" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-soft hover:bg-[#ECEAE3]"><KeyRound size={18} /></Link>
              <button onClick={logout} aria-label="تسجيل الخروج" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-soft hover:bg-[#ECEAE3]"><LogOut size={18} /></button>
            </div>
          ) : (
            <Link href="/login" className="flex min-h-11 items-center gap-1.5 text-sm font-semibold"><UserRound size={16} /> تسجيل الدخول</Link>
          )}
        </div>
        {nav.length > 0 && (
          <nav className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
            {nav.map(({ href, label, icon: Icon, exact }) => {
              const on = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
              const n = counts?.[href];
              return (
                <Link key={href} href={href}
                  className={cx("flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium",
                    on ? "bg-brand text-white hover:text-white" : "bg-[#F1EFE9] text-ink-soft")}>
                  <Icon size={15} /> {label}
                  {n != null && <span className={cx("rounded-full px-2 text-xs font-bold", on ? "bg-white/20" : "bg-mint text-brand")}>{n}</span>}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <aside className="no-print sticky top-0 hidden h-screen w-[270px] shrink-0 flex-col overflow-y-auto md:flex gap-[22px] border-l border-line bg-white px-4 py-6">
        <Link href="/" className="flex items-center gap-3 px-1.5" style={{ color: "inherit" }}>
          <LogoMark size={42} />
          <span className="flex flex-col leading-tight">
            <span className="text-[17px] font-bold">قارن</span>
            <span className="text-[13px] text-muted">{user ? portal[user.role] : "قارن عروض التأمين الصحي بوضوح"}</span>
          </span>
        </Link>

        <nav className="flex flex-col gap-1.5">
          {nav.map(({ href, label, icon: Icon, exact }) => {
            const on = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
            const n = counts?.[href];
            return (
              <Link key={href} href={href}
                className={cx("flex min-h-11 items-center justify-between gap-2.5 rounded-[10px] px-3.5 py-2.5 text-[15px] font-medium",
                  on ? "bg-brand text-white hover:text-white" : "text-ink-soft hover:bg-[#ECEAE3] hover:text-ink")}>
                <span className="flex items-center gap-2.5"><Icon size={17} /> {label}</span>
                {n != null && <span className={cx("rounded-full px-2.5 text-[13px] font-bold", on ? "bg-white/20 text-white" : "bg-mint text-brand")}>{n}</span>}
              </Link>
            );
          })}
        </nav>

        {user && (
          <div className="mt-auto flex flex-col gap-1 rounded-xl border border-line bg-paper p-3.5">
            <span className="text-[13px] text-muted">حسابك</span>
            <span className="font-semibold">{org}</span>
            <span className="text-[13px] text-muted">{user.fullName} · {roleLabels[user.role]}</span>
            {user.role === "INSURER" && <span className="text-[13px] text-muted">لا تظهر هويتكم للعميل إلا إذا اختار عرضكم.</span>}
            {user.role === "CLIENT" && <span className="text-[13px] text-muted">اسم شركتكم لا يظهر لشركات التأمين إلا إذا اخترتم عرضها.</span>}
            <div className="mt-2 flex gap-1 border-t border-divider pt-2">
              <Link href="/account/password" title="تغيير كلمة المرور"
                className={cx("flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold hover:bg-[#ECEAE3]", pathname === "/account/password" ? "bg-mint text-brand-dark" : "text-ink-soft")}>
                <KeyRound size={15} /> كلمة المرور
              </Link>
              <button onClick={logout} title="تسجيل الخروج" className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold text-ink-soft hover:bg-[#ECEAE3]">
                <LogOut size={15} /> خروج
              </button>
            </div>
          </div>
        )}
        {!user && <Link href="/login" className="mt-auto flex items-center gap-2 font-semibold"><UserRound size={16} /> تسجيل الدخول</Link>}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 pb-10 pt-5 md:gap-6 md:px-9 md:pb-12 md:pt-8">
          {badge && <div className="no-print flex justify-end">{badge}</div>}
          {ready && !mustChange ? children : <Spinner />}
        </div>
        <footer className="no-print px-4 py-4 text-xs text-muted md:px-9">
          قارن · برمجان هيئة التأمين 2026 · شركات التأمين والعملاء في هذا العرض بيانات تجريبية
        </footer>
      </main>
    </div>
  );
}

export function PageHeader({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow && <div className="text-sm font-semibold text-brand">{eyebrow}</div>}
        <h1 className="m-0 text-[22px] font-bold leading-tight text-ink md:text-[28px]">{title}</h1>
        {sub && <div className="text-base text-muted">{sub}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
