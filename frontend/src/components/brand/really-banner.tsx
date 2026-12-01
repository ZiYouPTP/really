"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Info,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import { Viewfinder } from "@/components/ui/viewfinder";
import { ReallyWordmark } from "./really-wordmark";

const DESCRIPTION_TEXT =
  "Xác thực ảnh khiếu nại đổi trả theo thời gian thực. Người mua chụp liên tiếp 3 thử thách ngẫu nhiên ngay tại chỗ để ngăn chỉnh sửa ảnh và đối chiếu tự động bằng AI.";

const SIDEBAR_TEXT =
  "Xác thực ảnh hoàn hàng thời gian thực qua thử thách CAPTCHA 3 bước.";

const DEMO_STEPS: {
  label: string;
  shortLabel: string;
  timer: string;
  progress: number;
  photo: string;
}[] = [
  {
    label: "1/3 · Chụp vị trí áo bị rách",
    shortLabel: "Áo lỗi",
    timer: "01:56",
    progress: 96,
    photo: "/demo/shirt-defect.jpg",
  },
  {
    label: '2/3 · Giơ tay "Hi" với 2 ngón',
    shortLabel: 'Tay "Hi"',
    timer: "01:51",
    progress: 78,
    photo: "/demo/shirt-peace.jpg",
  },
  {
    label: "3/3 · Góc nghiêng + mã 472",
    shortLabel: "Mã 472",
    timer: "01:46",
    progress: 62,
    photo: "/demo/shirt-code.jpg",
  },
];

type AnimPhase = {
  stepIndex: number;
  snapping: boolean;
  capturedCount: number;
  verified: boolean;
};

const TIMELINE: AnimPhase[] = [
  { stepIndex: 0, snapping: false, capturedCount: 0, verified: false },
  { stepIndex: 0, snapping: true, capturedCount: 0, verified: false },
  { stepIndex: 0, snapping: false, capturedCount: 1, verified: false },
  { stepIndex: 1, snapping: false, capturedCount: 1, verified: false },
  { stepIndex: 1, snapping: true, capturedCount: 1, verified: false },
  { stepIndex: 1, snapping: false, capturedCount: 2, verified: false },
  { stepIndex: 2, snapping: false, capturedCount: 2, verified: false },
  { stepIndex: 2, snapping: true, capturedCount: 2, verified: false },
  { stepIndex: 2, snapping: false, capturedCount: 3, verified: false },
  { stepIndex: 2, snapping: false, capturedCount: 3, verified: true },
  { stepIndex: 2, snapping: false, capturedCount: 3, verified: true },
];

export function ReallyBanner({
  variant = "showcase",
  defaultOpen = true,
  onScrollToAuth,
}: {
  variant?: "showcase" | "sidebar";
  defaultOpen?: boolean;
  onScrollToAuth?: () => void;
}) {
  const targetText = variant === "sidebar" ? SIDEBAR_TEXT : DESCRIPTION_TEXT;
  const [typedLen, setTypedLen] = useState(0);
  const [tick, setTick] = useState(0);
  const [showPreview, setShowPreview] = useState(defaultOpen);

  useEffect(() => {
    const id = setInterval(() => {
      setTypedLen((prev) => {
        if (prev >= targetText.length) {
          clearInterval(id);
          return prev;
        }
        return prev + 1;
      });
    }, 20);
    return () => clearInterval(id);
  }, [targetText]);

  useEffect(() => {
    const id = setInterval(() => {
      setTick((prev) => (prev + 1) % TIMELINE.length);
    }, 800);
    return () => clearInterval(id);
  }, []);

  const phase = TIMELINE[tick];
  const currentStep = DEMO_STEPS[phase.stepIndex];
  const isTyping = typedLen < targetText.length;

  // Chế độ cột trái trang Đơn hàng: hiển thị sẵn khung hiệu ứng CAPTCHA vừa khít cột
  if (variant === "sidebar") {
    return (
      <div className="rounded-2xl border border-ink-900/10 bg-white p-4 shadow-2xs dark:border-white/10 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <ReallyWordmark size="sidebar" />
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full border border-ink-900/10 bg-ink-50 px-2.5 py-1 text-[11px] font-medium text-ink-700 hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            {showPreview ? "Thu gọn" : "Xem mẫu"}
            <ChevronDown
              size={12}
              className={`transition-transform ${showPreview ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-ink-600 dark:text-zinc-300">
          {targetText.slice(0, typedLen)}
          <span
            aria-hidden
            className={`ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 bg-captcha dark:bg-blue-400 ${
              isTyping ? "opacity-100" : "animate-pulse opacity-60"
            }`}
          />
        </p>

        {showPreview ? (
          <div className="mt-3 rounded-lg border border-ink-900/12 bg-white p-1.5 shadow-xs dark:border-white/15 dark:bg-[#141418]">
            <div className="relative overflow-hidden rounded-t bg-captcha px-2.5 pb-2 pt-1.5 text-white">
              <div className="flex items-center justify-between gap-1 text-[11px] font-medium">
                <span className="truncate">
                  {phase.verified ? "Đủ 3/3 ảnh thật" : currentStep.label}
                </span>
                <span className="shrink-0 font-mono text-[10px]">{currentStep.timer}</span>
              </div>
              <div aria-hidden className="absolute bottom-0 left-0 right-0 h-[2px] bg-black/15">
                <div
                  className="h-full bg-white/90 transition-[width] duration-500"
                  style={{ width: `${currentStep.progress}%` }}
                />
              </div>
            </div>

            {/* Khung camera thu nhỏ kèm hiệu ứng quét + nháy tách */}
            <div className="relative mt-1 aspect-[16/9] w-full overflow-hidden rounded-[3px] bg-ink-950">
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh demo tĩnh */}
              <img
                key={currentStep.photo}
                src={currentStep.photo}
                alt={currentStep.shortLabel}
                className={`h-full w-full object-cover transition-transform duration-300 ${
                  phase.snapping ? "scale-[1.05]" : "scale-100"
                }`}
              />
              <Viewfinder inset={6} />
              <div
                aria-hidden
                className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-200 ${
                  phase.snapping ? "opacity-85" : "opacity-0"
                }`}
              />
            </div>

            <div className="mt-1 grid grid-cols-3 gap-1">
              {DEMO_STEPS.map((step, idx) => {
                const filled = idx < phase.capturedCount;
                const justCaptured = filled && idx === phase.capturedCount - 1 && !phase.verified;
                return (
                  <div
                    key={step.shortLabel}
                    className={`relative aspect-square overflow-hidden rounded-[3px] border ${
                      filled
                        ? "border-captcha"
                        : "border-dashed border-ink-300 bg-ink-50 dark:border-white/15 dark:bg-zinc-800/80"
                    } ${justCaptured ? "animate-tile-pop" : ""}`}
                  >
                    {filled ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh demo tĩnh */}
                        <img
                          src={step.photo}
                          alt={step.shortLabel}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-0.5 top-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-captcha text-white">
                          <Check size={8} strokeWidth={3} />
                        </span>
                      </>
                    ) : (
                      <div className="flex h-full items-center justify-center font-mono text-[10px] text-ink-400 dark:text-zinc-400">
                        {idx + 1}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-1.5 flex items-center justify-between border-t border-ink-900/8 pt-1.5 dark:border-white/10">
              <span className="text-[10px] font-medium text-ink-600 dark:text-zinc-300">
                {phase.verified ? "Đã xác minh · 94/100" : `${phase.capturedCount}/3 ảnh thật`}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-semibold text-white ${
                  phase.verified ? "bg-good" : "bg-captcha"
                }`}
              >
                {phase.verified ? "Đáng tin" : "CAPTCHA"}
              </span>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <section
      aria-label="Giới thiệu hệ thống REALLY!"
      className="animate-fade-up relative flex min-h-[calc(100dvh-4.5rem)] flex-col justify-between py-3 lg:min-h-0 lg:py-0"
    >
      {/* Tỉ lệ thoáng rõ ràng: xếp dọc ở màn trung bình, xếp ngang cân đối từ xl (1280px+) trở lên */}
      <div className="flex flex-col items-center gap-6 xl:flex-row xl:items-center xl:justify-start xl:gap-8 2xl:gap-12">
        {/* Cột chữ + mô tả đánh chữ */}
        <div className="w-full min-w-0 xl:flex-1">
          <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-ink-900/10 bg-white px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-ink-700 shadow-2xs sm:text-[11px] dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-captcha opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-captcha" />
            </span>
            Live Anti-Fraud Verification
          </span>

          <div className="mt-4 xl:mt-5">
            <ReallyWordmark size="hero" />
          </div>

          <p className="mt-3 min-h-[3.8rem] max-w-md text-[13px] leading-relaxed text-ink-600 sm:mt-4 sm:min-h-[4.2rem] sm:text-base dark:text-zinc-300">
            {DESCRIPTION_TEXT.slice(0, typedLen)}
            <span
              aria-hidden
              className={`ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-captcha dark:bg-blue-400 ${
                isTyping ? "opacity-100" : "animate-pulse opacity-65"
              }`}
            />
          </p>

          {/* 3 chỉ số luôn thẳng trên 1 hàng với nhãn gọn */}
          <div className="mt-4 grid max-w-md grid-cols-3 divide-x divide-ink-900/10 border-t border-ink-900/8 pt-3.5 sm:mt-5 sm:pt-4 dark:divide-white/10 dark:border-white/10">
            <div className="pr-2 sm:pr-3">
              <p className="whitespace-nowrap font-mono text-sm font-semibold text-ink-950 sm:text-base xl:text-lg dark:text-zinc-50">
                120s
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] text-ink-500 dark:text-zinc-400">
                Chụp trực tiếp
              </p>
            </div>
            <div className="px-2 sm:px-3">
              <p className="whitespace-nowrap font-mono text-sm font-semibold text-ink-950 sm:text-base xl:text-lg dark:text-zinc-50">
                3 bước
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] text-ink-500 dark:text-zinc-400">
                Thử thách
              </p>
            </div>
            <div className="pl-2 sm:pl-3">
              <p className="whitespace-nowrap font-mono text-sm font-semibold text-ink-950 sm:text-base xl:text-lg dark:text-zinc-50">
                5 tín hiệu
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] text-ink-500 dark:text-zinc-400">
                AI đối chiếu
              </p>
            </div>
          </div>
        </div>

        {/* Khung CAPTCHA bay bổng nhiều lớp, giữ khoảng cách an toàn không bao giờ đè lên chữ */}
        <div className="w-full max-w-[305px] shrink-0 sm:max-w-[325px] 2xl:max-w-[375px]">
          <div className="relative py-4 sm:py-5">
            <div
              aria-hidden
              className="absolute inset-x-2 inset-y-6 rotate-[3.5deg] rounded-[12px] border border-ink-900/10 bg-white/80 shadow-sm dark:border-white/10 dark:bg-zinc-900/70"
            />

            <div className="animate-float-tilt relative z-10 rounded-[10px] border border-ink-900/15 bg-white p-2.5 shadow-[0_28px_64px_-16px_rgba(10,10,12,0.22)] transition-all duration-300 dark:border-white/15 dark:bg-[#141418] dark:shadow-[0_28px_64px_-16px_rgba(0,0,0,0.75)]">
              <div className="animate-float-badge-top absolute -top-4 right-1 z-20 flex items-center gap-2 rounded-[6px] border border-ink-900/15 bg-white px-3 py-1.5 shadow-[0_12px_24px_rgba(10,10,12,0.14)] sm:-right-3 dark:border-white/15 dark:bg-zinc-800 dark:shadow-[0_12px_24px_rgba(0,0,0,0.5)]">
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border transition-colors ${
                    phase.verified
                      ? "border-good bg-good text-white"
                      : "border-captcha bg-captcha-soft text-captcha dark:bg-blue-950/70 dark:text-blue-300"
                  }`}
                >
                  <Check size={11} strokeWidth={2.75} />
                </span>
                <span className="text-[11px] font-medium text-ink-900 dark:text-zinc-100">
                  {phase.verified ? "Ảnh thật đã xác minh" : "Chụp thật 100%"}
                </span>
                <RotateCw size={12} className="text-ink-400 dark:text-zinc-400" />
              </div>

              <div className="animate-float-badge-bottom absolute -bottom-3 -left-2 z-20 hidden items-center gap-1.5 rounded-lg border border-ink-950 bg-ink-950 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg sm:flex dark:border-zinc-200 dark:bg-zinc-100 dark:text-zinc-950">
                <ShieldCheck size={13} className="text-emerald-400 dark:text-emerald-600" />
                <span className="font-mono">
                  {phase.verified ? "AI Score · 94/100" : `Live · ${currentStep.timer}`}
                </span>
              </div>

              <div className="relative overflow-hidden rounded-t-[6px] bg-captcha px-3.5 pb-3 pt-2.5 text-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-white/80">
                      {phase.verified ? "Hoàn tất xác thực" : "Thử thách chụp · Mã 472"}
                    </p>
                    <p className="truncate text-xs font-semibold sm:text-sm">
                      {phase.verified ? "Đã thu đủ 3 ảnh thật" : currentStep.label}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-black/20 px-2 py-0.5 font-mono text-[11px] tabular-nums">
                    <Clock size={11} strokeWidth={2} />
                    {currentStep.timer}
                  </span>
                </div>
                <div aria-hidden className="absolute bottom-0 left-0 right-0 h-[3px] bg-black/15">
                  <div
                    className="h-full bg-white/90 transition-[width] duration-500"
                    style={{ width: `${currentStep.progress}%` }}
                  />
                </div>
              </div>

              <div className="relative mt-1.5 aspect-[16/10] w-full overflow-hidden rounded-[5px] border border-ink-900/10 bg-ink-950 dark:border-white/15">
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh demo tĩnh */}
                <img
                  key={currentStep.photo}
                  src={currentStep.photo}
                  alt={currentStep.shortLabel}
                  className={`h-full w-full object-cover transition-transform duration-500 ${
                    phase.snapping ? "scale-[1.06]" : "scale-100"
                  }`}
                />
                <Viewfinder inset={10} />

                {!phase.verified ? (
                  <div
                    aria-hidden
                    className="animate-scan-sweep pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-transparent via-white/30 to-transparent"
                  />
                ) : null}

                <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2">
                  <span className="rounded-md bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                    {phase.verified
                      ? "Khớp áo linen · Đủ 3 góc"
                      : phase.snapping
                        ? "Tách! Đang lưu vào ô…"
                        : `Đang căn: ${currentStep.shortLabel}`}
                  </span>
                  <span className="relative inline-flex h-8 w-8 items-center justify-center">
                    {phase.snapping ? (
                      <span
                        aria-hidden
                        className="absolute inset-0 animate-ping rounded-full bg-white/80"
                      />
                    ) : null}
                    <span
                      className={`relative inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-sm transition-transform duration-150 ${
                        phase.snapping ? "scale-90 bg-captcha text-white" : "bg-black/45 text-white"
                      }`}
                    >
                      <Camera size={14} strokeWidth={1.85} />
                    </span>
                  </span>
                </div>

                <div
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-200 ${
                    phase.snapping ? "opacity-90" : "opacity-0"
                  }`}
                />
              </div>

              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {DEMO_STEPS.map((step, idx) => {
                  const filled = idx < phase.capturedCount;
                  const justCaptured = filled && idx === phase.capturedCount - 1 && !phase.verified;

                  return (
                    <div
                      key={step.shortLabel}
                      className={`relative aspect-square overflow-hidden rounded-[5px] border transition-colors duration-300 ${
                        filled
                          ? "border-captcha bg-ink-100 dark:bg-zinc-800"
                          : "border-dashed border-ink-300 bg-ink-50 dark:border-white/15 dark:bg-zinc-800/80"
                      } ${justCaptured ? "animate-tile-pop" : ""}`}
                    >
                      {filled ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh demo tĩnh */}
                          <img
                            src={step.photo}
                            alt={step.shortLabel}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute left-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-captcha text-white shadow-xs">
                            <Check size={10} strokeWidth={2.75} />
                          </span>
                          <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
                            {step.shortLabel}
                          </span>
                        </>
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-1 p-1 text-center text-ink-500 dark:text-zinc-300">
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-ink-200 font-mono text-[10px] font-semibold text-ink-700 dark:bg-zinc-700 dark:text-zinc-100">
                            {idx + 1}
                          </span>
                          <span className="text-[10px] font-medium leading-tight">
                            {step.shortLabel}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-ink-900/8 pt-2 dark:border-white/10">
                <div className="flex items-center gap-2 text-ink-500 dark:text-zinc-400">
                  <RotateCw size={13} strokeWidth={1.75} />
                  <Camera size={13} strokeWidth={1.75} />
                  <Info size={13} strokeWidth={1.75} />
                  <span className="text-[11px] font-medium text-ink-700 dark:text-zinc-200">
                    {phase.verified ? "3/3 ảnh đạt" : `${phase.capturedCount}/3 ảnh`}
                  </span>
                </div>

                <span
                  className={`rounded-[5px] px-3 py-1 text-[11px] font-semibold transition-colors ${
                    phase.verified
                      ? "bg-good text-white"
                      : "bg-captcha text-white opacity-90"
                  }`}
                >
                  {phase.verified ? "Đáng tin · 94/100" : "Xác thực"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {onScrollToAuth ? (
        <div className="mt-2 flex justify-center pb-1 lg:hidden">
          <button
            type="button"
            onClick={onScrollToAuth}
            className="inline-flex items-center gap-2 rounded-full border border-ink-900/15 bg-white px-5 py-2.5 text-xs font-semibold text-ink-950 shadow-sm active:scale-95 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
          >
            Đăng nhập / Tạo tài khoản
            <ArrowDown size={14} className="animate-bounce" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
