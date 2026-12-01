"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, PackageCheck, ShieldAlert, Sparkles, Store, UserCheck } from "lucide-react";
import { ReallyWordmark } from "@/components/brand/really-wordmark";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { MockBadge } from "@/components/ui/mock-badge";
import { ROLE_HOME, ROLE_LABEL, type UserRole } from "@/lib/auth";
import { useClaim } from "@/lib/claim-store";

const ROLE_BADGE_STYLE: Record<UserRole, string> = {
  buyer:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  seller:
    "bg-captcha-soft text-captcha border-captcha/25 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70",
  admin:
    "bg-ink-950 text-white border-ink-950 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-200",
};

export function WorkspaceHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, logout, claims } = useClaim();

  const pendingRefundCount = claims.filter((c) => c.sellerDecision === "pending").length;

  async function handleLogout() {
    await logout();
    router.push("/");
  }

  const navItems =
    currentUser?.role === "admin"
      ? [
          { href: "/admin", label: "Admin Demo", icon: ShieldAlert },
          { href: "/nguoi-ban", label: "Trang Người Bán", icon: Store, badge: pendingRefundCount },
          { href: "/don-hang", label: "Trang Người Mua", icon: PackageCheck },
        ]
      : currentUser?.role === "seller"
        ? [
            {
              href: "/nguoi-ban",
              label: "Workspace Người Bán",
              icon: Store,
              badge: pendingRefundCount,
            },
          ]
        : [
            { href: "/don-hang", label: "Đơn hàng của tôi", icon: PackageCheck },
            { href: "/khieu-nai", label: "Gửi khiếu nại", icon: UserCheck },
          ];

  const homeHref = currentUser ? ROLE_HOME[currentUser.role] : "/";

  return (
    <header className="sticky top-0 z-30 w-full border-b border-ink-900/8 bg-white/85 backdrop-blur-md transition-colors dark:border-white/10 dark:bg-zinc-950/85">
      <div className="flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 xl:px-14">
        <div className="flex items-center gap-3 sm:gap-6">
          <Link href={homeHref} className="flex items-center gap-2.5">
            <ReallyWordmark size="nav" />
            {currentUser ? (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${ROLE_BADGE_STYLE[currentUser.role]}`}
              >
                {ROLE_LABEL[currentUser.role]}
              </span>
            ) : null}
          </Link>

          {currentUser ? (
            <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors ${
                      active
                        ? "bg-ink-950 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-ink-600 hover:bg-ink-100 hover:text-ink-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-zinc-50"
                    }`}
                  >
                    <Icon size={15} strokeWidth={1.75} />
                    <span>{item.label}</span>
                    {item.badge ? (
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-medium ${
                          active
                            ? "bg-white/20 text-white dark:bg-zinc-900/15 dark:text-zinc-950"
                            : "bg-bad text-white"
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          ) : null}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/thu-ngay"
            className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:inline-flex ${
              pathname === "/thu-ngay"
                ? "border-captcha bg-captcha-soft text-captcha dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-300"
                : "border-ink-900/12 bg-white text-ink-700 hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            <Sparkles size={13} strokeWidth={1.75} />
            Thử ngay
          </Link>
          <ThemeToggle />
          <div className="hidden sm:block">
            <MockBadge />
          </div>

          {currentUser ? (
            <>
              <div className="hidden text-right lg:block">
                <p className="text-xs font-medium text-ink-900 dark:text-zinc-100">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-ink-500 dark:text-zinc-400">
                  {currentUser.shopName || currentUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-900/12 bg-white px-3 text-xs font-medium text-ink-700 hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <LogOut size={14} strokeWidth={1.75} />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {currentUser?.role === "admin" ? (
        <nav
          aria-label="Điều hướng Admin trên di động"
          className="flex gap-1.5 overflow-x-auto border-t border-ink-900/6 px-4 py-2 md:hidden dark:border-white/10"
        >
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  active
                    ? "bg-ink-950 text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "bg-ink-100 text-ink-700 dark:bg-zinc-800 dark:text-zinc-200"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}
