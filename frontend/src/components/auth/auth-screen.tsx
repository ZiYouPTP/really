"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, PackageCheck, ShieldAlert, Sparkles, Store, UserPlus } from "lucide-react";
import { ReallyBanner } from "@/components/brand/really-banner";
import { ReallyWordmark } from "@/components/brand/really-wordmark";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { InlineErrorNotice } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { MockBadge } from "@/components/ui/mock-badge";
import { isMockApi } from "@/lib/api/client";
import { ROLE_HOME, type UserRole } from "@/lib/auth";
import { useClaim } from "@/lib/claim-store";

type AuthMode = "login" | "register";

export function AuthScreen() {
  const router = useRouter();
  const {
    currentUser,
    authChecked,
    authNotice,
    clearAuthNotice,
    login,
    loginAsDemo,
    registerAccount,
  } = useClaim();

  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState(isMockApi ? "buyer@really.vn" : "");
  const [password, setPassword] = useState(isMockApi ? "123456" : "");
  const [name, setName] = useState("");
  const [regRole, setRegRole] = useState<Extract<UserRole, "buyer" | "seller">>("buyer");
  const [shopName, setShopName] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  useEffect(() => {
    if (authChecked && currentUser) {
      router.replace(ROLE_HOME[currentUser.role]);
    }
  }, [authChecked, currentUser, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    clearAuthNotice();
    setSubmitting(true);

    try {
      if (mode === "login") {
        const res = await login(email, password);
        if (!res.ok) {
          setError({ message: res.message, requestId: res.requestId });
          return;
        }
        router.push(res.redirectTo);
        return;
      }

      const res = await registerAccount({
        name,
        email,
        password,
        role: regRole,
        shopName,
        address,
      });
      if (!res.ok) {
        setError({ message: res.message, requestId: res.requestId });
        return;
      }
      router.push(res.redirectTo);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDemo(role: UserRole) {
    if (!isMockApi || submitting) return;
    setError(null);
    clearAuthNotice();
    setSubmitting(true);
    try {
      const res = await loginAsDemo(role);
      if (res.ok) {
        router.push(res.redirectTo);
      } else {
        setError({ message: res.message });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function scrollToAuth() {
    document.getElementById("auth-panel")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="bg-editorial-grid flex min-h-dvh w-full flex-col overflow-x-hidden">
      <header className="w-full border-b border-ink-900/8 bg-white/85 backdrop-blur-md transition-colors dark:border-white/10 dark:bg-zinc-950/85">
        <div className="flex h-16 w-full items-center justify-between px-4 sm:px-6 lg:px-12 xl:px-16">
          <div className="flex items-center gap-3">
            <ReallyWordmark size="nav" />
            <span className="hidden text-xs text-ink-500 sm:inline dark:text-zinc-400">
              Xác thực hoàn hàng chống gian lận cho sàn thương mại điện tử
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              href="/thu-ngay"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-captcha/25 bg-captcha-soft px-3 text-xs font-medium text-captcha transition-colors hover:bg-captcha hover:text-white dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
            >
              <Sparkles size={13} strokeWidth={1.85} />
              Thử ngay
            </Link>
            <ThemeToggle />
            <div className="hidden sm:block">
              <MockBadge />
            </div>
          </div>
        </div>
      </header>

      {/* Toàn màn hình thoáng trên desktop; dùng flex với cột đăng nhập cố định vừa vặn để hero không bị ép đè chữ */}
      <main className="flex w-full flex-1 flex-col justify-center gap-8 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:gap-8 lg:px-8 lg:py-8 xl:px-10 2xl:gap-12 2xl:px-14">
        {/* Khối giới thiệu REALLY! + hiệu ứng CAPTCHA: hiện đầu tiên trên cả điện thoại và desktop */}
        <div className="min-w-0 flex-1">
          <ReallyBanner variant="showcase" onScrollToAuth={scrollToAuth} />
        </div>

        {/* Khối Đăng nhập / Tạo tài khoản cố định chiều rộng hợp lý để không ép cột trái ở 1280px */}
        <div id="auth-panel" className="w-full shrink-0 pb-10 lg:w-[400px] lg:pb-0 xl:w-[425px] 2xl:w-[460px]">
          <div className="animate-fade-up w-full rounded-2xl border border-ink-900/10 bg-white p-6 shadow-[0_24px_48px_-24px_rgba(10,10,12,0.16)] sm:p-7 dark:border-white/10 dark:bg-zinc-900 dark:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.75)]">
            <div className="mb-4">
              <h1 className="text-lg font-semibold text-ink-950 dark:text-zinc-50">
                {mode === "login" ? "Đăng nhập hệ thống" : "Tạo tài khoản mới"}
              </h1>
              <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">
                {mode === "login"
                  ? isMockApi
                    ? "Chọn vai trò hoặc đăng nhập bằng tài khoản của bạn"
                    : "Đăng nhập bằng tài khoản Người mua, Người bán hoặc Admin được cấp"
                  : "Đăng ký tài khoản Người mua hoặc Người bán để trải nghiệm"}
              </p>
            </div>

            {isMockApi ? (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition-all ${
                    mode === "login"
                      ? "bg-white text-ink-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-ink-600 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                    setEmail("");
                    setPassword("");
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition-all ${
                    mode === "register"
                      ? "bg-white text-ink-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-ink-600 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  Tạo tài khoản
                </button>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
              {authNotice ? (
                <InlineErrorNotice message={authNotice} tone="warn" />
              ) : null}

              {mode === "register" ? (
                <>
                  <div>
                    <span className="block text-xs font-medium text-ink-700 dark:text-zinc-300">
                      Loại tài khoản
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRegRole("buyer")}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                          regRole === "buyer"
                            ? "border-ink-950 bg-ink-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                            : "border-ink-900/12 bg-white text-ink-700 hover:bg-ink-50 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        }`}
                      >
                        <PackageCheck size={16} strokeWidth={1.75} />
                        Người mua
                      </button>
                      <button
                        type="button"
                        onClick={() => setRegRole("seller")}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                          regRole === "seller"
                            ? "border-captcha bg-captcha text-white"
                            : "border-ink-900/12 bg-white text-ink-700 hover:bg-ink-50 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        }`}
                      >
                        <Store size={16} strokeWidth={1.75} />
                        Người bán
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                    >
                      Họ và tên
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ví dụ: Nguyễn Minh Quân"
                      className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 transition focus:border-captcha focus:outline-none focus:ring-4 focus:ring-captcha/10 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                    />
                  </div>

                  {regRole === "seller" ? (
                    <div>
                      <label
                        htmlFor="auth-shop"
                        className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                      >
                        Tên cửa hàng
                      </label>
                      <input
                        id="auth-shop"
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="Ví dụ: Tiệm Gốm Sài Gòn"
                        className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 transition focus:border-captcha focus:outline-none focus:ring-4 focus:ring-captcha/10 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                      />
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="auth-addr"
                        className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                      >
                        Địa chỉ giao hàng
                      </label>
                      <input
                        id="auth-addr"
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Quận / Thành phố"
                        className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 transition focus:border-captcha focus:outline-none focus:ring-4 focus:ring-captcha/10 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                      />
                    </div>
                  )}
                </>
              ) : null}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                >
                  Email đăng nhập
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@really.vn"
                  className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 transition focus:border-captcha focus:outline-none focus:ring-4 focus:ring-captcha/10 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-pass"
                  className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                >
                  Mật khẩu
                </label>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 transition focus:border-captcha focus:outline-none focus:ring-4 focus:ring-captcha/10 dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
                />
              </div>

              {error ? (
                <InlineErrorNotice message={error.message} requestId={error.requestId} />
              ) : null}

              <Button type="submit" size="lg" className="mt-1 w-full" disabled={submitting}>
                {submitting ? (
                  mode === "login" ? "Đang đăng nhập…" : "Đang tạo tài khoản…"
                ) : mode === "login" ? (
                  <>
                    Đăng nhập hệ thống
                    <ArrowRight size={16} strokeWidth={1.8} />
                  </>
                ) : (
                  <>
                    <UserPlus size={16} strokeWidth={1.8} />
                    Tạo tài khoản và vào trang
                  </>
                )}
              </Button>
            </form>

            {/* Truy cập nhanh Demo BTC (chỉ hiển thị ở chế độ API giả lập) */}
            {isMockApi ? (
              <div className="mt-6 border-t border-ink-900/8 pt-4 dark:border-white/10">
                <p className="text-xs font-medium text-ink-600 dark:text-zinc-400">
                  Truy cập nhanh vai trò (Demo BTC)
                </p>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleQuickDemo("buyer")}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-ink-900/10 bg-ink-50 px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-ink-900/25 hover:bg-white disabled:opacity-50 sm:flex-col sm:items-start dark:border-white/15 dark:bg-zinc-800/80 dark:hover:border-white/30 dark:hover:bg-zinc-800"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ink-950 dark:text-zinc-100">
                      <PackageCheck
                        size={14}
                        className="shrink-0 text-emerald-600 dark:text-emerald-400"
                      />
                      Người mua
                    </span>
                    <span className="w-full truncate font-mono text-[10px] text-ink-500 dark:text-zinc-400">
                      buyer@really.vn
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleQuickDemo("seller")}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-ink-900/10 bg-ink-50 px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-captcha hover:bg-captcha-soft/40 disabled:opacity-50 sm:flex-col sm:items-start dark:border-white/15 dark:bg-zinc-800/80 dark:hover:border-blue-400/60 dark:hover:bg-blue-950/40"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ink-950 dark:text-zinc-100">
                      <Store size={14} className="shrink-0 text-captcha dark:text-blue-400" />
                      Người bán
                    </span>
                    <span className="w-full truncate font-mono text-[10px] text-ink-500 dark:text-zinc-400">
                      seller@really.vn
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleQuickDemo("admin")}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-ink-950 bg-ink-950 px-3 py-2.5 text-left text-white transition-all hover:-translate-y-0.5 hover:bg-ink-800 disabled:opacity-50 sm:flex-col sm:items-start dark:border-zinc-200 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold">
                      <ShieldAlert size={14} className="shrink-0" />
                      Admin Demo
                    </span>
                    <span className="w-full truncate font-mono text-[10px] text-white/75 dark:text-zinc-600">
                      admin@really.vn
                    </span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
