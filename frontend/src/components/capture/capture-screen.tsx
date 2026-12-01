"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  Info,
  LoaderCircle,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  SwitchCamera,
  X,
} from "lucide-react";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { Button, LinkButton } from "@/components/ui/button";
import { ProductThumb } from "@/components/ui/product-thumb";
import { Viewfinder } from "@/components/ui/viewfinder";
import { isMockApi } from "@/lib/api/client";
import { MOCK_SCENARIOS } from "@/lib/api/mock";
import {
  ApiError,
  type CaptchaStep,
  type CapturedPhoto,
  type Challenge,
} from "@/lib/api/types";
import {
  createChallenge,
  pollClaimVerification,
  verifyClaim,
} from "@/lib/api/verification-api";
import { CAPTCHA_SLOT_COUNT, useClaim } from "@/lib/claim-store";
import { findOrderFromList, formatVnd, getOrderImageSrc } from "@/lib/orders";
import { buildCaptchaSteps } from "./captcha-challenges";
import { createDemoPhoto } from "./demo-photo";
import { PoseGuide } from "./pose-guide";
import { useCamera, type CameraStatus } from "./use-camera";
import { formatRemaining, useNow } from "./use-now";

const CHALLENGE_TTL_MS = 120_000;

const SIGNAL_STEPS = [
  "Đúng thử thách CAPTCHA",
  "Khớp sản phẩm gốc",
  "Nhất quán giữa các góc",
  "Vết hỏng hợp lý",
  "Pháp y ảnh",
];

const CAMERA_MESSAGES: Record<Exclude<CameraStatus, "ready" | "starting">, string> = {
  denied: "Bạn đang chặn quyền camera. Cho phép camera trong cài đặt trình duyệt rồi thử lại",
  unavailable: "Không tìm thấy camera trên thiết bị này",
  insecure: "Camera chỉ chạy trên trang HTTPS hoặc localhost",
  error: "Không mở được camera. Đóng ứng dụng khác đang dùng camera rồi thử lại",
};

function formatTimeStamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("vi-VN", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function CaptureScreen() {
  const { challenge, orderId } = useClaim();

  if (!challenge || !orderId) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink-50 dark:bg-zinc-950">
        <WorkspaceHeader />
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-sm text-ink-600 dark:text-zinc-300">
            Chưa có thử thách nào. Hãy chọn đơn hàng và tạo khiếu nại trước
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <LinkButton href="/don-hang" variant="secondary">
              Chọn từ đơn hàng
            </LinkButton>
            <LinkButton href="/khieu-nai">Tạo khiếu nại</LinkButton>
          </div>
        </main>
      </div>
    );
  }

  return <CaptureView challenge={challenge} orderId={orderId} />;
}

function CaptureView({ challenge, orderId }: { challenge: Challenge; orderId: string }) {
  const router = useRouter();
  const claim = useClaim();
  const { slots, photos, orders } = claim;
  const order = findOrderFromList(orders, orderId);

  const steps = useMemo<CaptchaStep[]>(
    () => (claim.steps.length === CAPTCHA_SLOT_COUNT ? claim.steps : buildCaptchaSteps(challenge)),
    [claim.steps, challenge],
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef);
  const now = useNow();

  const [retakeSlot, setRetakeSlot] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pollStatus, setPollStatus] = useState<{
    claimId: string;
    attempt: number;
    maxAttempts: number;
  } | null>(null);
  const [renewing, setRenewing] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [error, setError] = useState<{
    message: string;
    canRenew: boolean;
    requestId?: string;
  } | null>(null);

  const submitAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      submitAbortRef.current?.abort();
    };
  }, []);

  const firstEmptyIndex = slots.findIndex((s) => s === null);
  const allCaptured = firstEmptyIndex === -1;
  const activeSlot =
    retakeSlot !== null ? retakeSlot : firstEmptyIndex !== -1 ? firstEmptyIndex : 0;
  const isReviewMode = allCaptured && retakeSlot === null;
  const activeStep = steps[activeSlot];

  const expiresAt = Date.parse(challenge.expires_at);
  const remaining = now === 0 ? CHALLENGE_TTL_MS : expiresAt - now;
  const expired = now !== 0 && remaining <= 0;
  const lowTime = !expired && remaining <= 30_000;
  const progressPct = Math.max(0, Math.min(100, (remaining / CHALLENGE_TTL_MS) * 100));

  const canCapture = !expired && !submitting && (!allCaptured || retakeSlot !== null);
  const canSubmit = !expired && !submitting && allCaptured;

  const captureSpanSeconds = useMemo(() => {
    if (photos.length < 2) return null;
    const times = photos.map((p) => Date.parse(p.capturedAt)).filter((t) => !Number.isNaN(t));
    if (times.length < 2) return null;
    return Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 1000));
  }, [photos]);

  function commitPhoto(blob: Blob, source: CapturedPhoto["source"]) {
    const photo: CapturedPhoto = {
      blob,
      url: URL.createObjectURL(blob),
      capturedAt: new Date().toISOString(),
      source,
    };
    claim.setPhotoAt(activeSlot, photo);
    setRetakeSlot(null);
  }

  async function handleShutter() {
    if (!canCapture) return;
    const blob = await camera.capture();
    if (!blob) return;
    setFlash(true);
    setTimeout(() => setFlash(false), 150);
    commitPhoto(blob, "camera");
  }

  async function handleDemoPhoto() {
    if (!canCapture) return;
    const blob = await createDemoPhoto(challenge.code, activeSlot, activeStep);
    if (blob) {
      setFlash(true);
      setTimeout(() => setFlash(false), 140);
      commitPhoto(blob, "demo");
    }
  }

  async function handleRenew() {
    setRenewing(true);
    setError(null);
    setRetakeSlot(null);
    try {
      claim.renewChallenge(await createChallenge(orderId));
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : "Không tạo được thử thách mới",
        canRenew: true,
        requestId: err instanceof ApiError ? err.requestId : undefined,
      });
    } finally {
      setRenewing(false);
    }
  }

  function handleCancelSubmit() {
    submitAbortRef.current?.abort();
    submitAbortRef.current = null;
    setSubmitting(false);
    setPollStatus(null);
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    const orderedPhotos = slots.filter((p): p is CapturedPhoto => p !== null);
    if (orderedPhotos.length < CAPTCHA_SLOT_COUNT) return;

    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;

    setSubmitting(true);
    setPollStatus(null);
    setError(null);
    let pendingClaimId: string | undefined;

    try {
      const outcome = await verifyClaim(
        {
          challengeId: challenge.challenge_id,
          orderId,
          description: claim.description,
          photos: orderedPhotos,
        },
        {
          mockScenario: claim.mockScenario,
          signal: controller.signal,
        },
      );

      let completedOutcome = outcome;
      if (completedOutcome.kind === "processing") {
        pendingClaimId = completedOutcome.claimId;
        setPollStatus({ claimId: completedOutcome.claimId, attempt: 1, maxAttempts: 20 });
        completedOutcome = await pollClaimVerification(completedOutcome.claimId, {
          intervalMs: completedOutcome.pollAfterMs ?? 2500,
          maxAttempts: 20,
          signal: controller.signal,
          onPoll: (attempt, maxAttempts) => {
            setPollStatus({ claimId: pendingClaimId!, attempt, maxAttempts });
          },
        });
      }

      const savedClaimId = await claim.setResult(completedOutcome.result, {
        claimId: completedOutcome.claimId,
        claim: completedOutcome.claim,
      });
      router.push(
        savedClaimId
          ? `/khieu-nai/ket-qua?claim=${encodeURIComponent(savedClaimId)}`
          : "/khieu-nai/ket-qua",
      );
    } catch (err) {
      if (controller.signal.aborted && (!err || (err instanceof ApiError && err.code === "request_aborted"))) {
        setSubmitting(false);
        setPollStatus(null);
        return;
      }

      setSubmitting(false);
      setPollStatus(null);

      if (err instanceof ApiError && err.code === "verification_still_processing" && pendingClaimId) {
        router.push(`/khieu-nai/ket-qua?claim=${encodeURIComponent(pendingClaimId)}`);
        return;
      }

      if (
        err instanceof ApiError &&
        (err.code === "challenge_expired" ||
          err.code === "challenge_replayed" ||
          err.status === 410 ||
          err.status === 409 ||
          (err.status === 404 && err.details?.resource === "challenge"))
      ) {
        setError({
          message: err.message,
          canRenew: true,
          requestId: err.requestId,
        });
      } else {
        setError({
          message: err instanceof ApiError ? err.message : "Gửi ảnh không thành công. Thử lại",
          canRenew: false,
          requestId: err instanceof ApiError ? err.requestId : undefined,
        });
      }
    } finally {
      if (submitAbortRef.current === controller) {
        submitAbortRef.current = null;
      }
    }
  }

  const cameraBlocked = camera.status !== "ready" && camera.status !== "starting";

  return (
    <div className="bg-editorial-grid flex min-h-dvh flex-col overflow-x-hidden">
      <WorkspaceHeader />

      <main className="w-full flex-1 px-4 pb-14 pt-6 sm:px-6 lg:px-10 xl:px-14">
        <div className="mb-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Link
              href={`/khieu-nai?order=${orderId}`}
              aria-label="Quay lại"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-ink-900/10 bg-white text-ink-700 hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ArrowLeft size={16} strokeWidth={1.8} />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-ink-950 sm:text-lg dark:text-zinc-50">
                Xác thực ảnh CAPTCHA
              </h1>
              <p className="text-xs text-ink-500 dark:text-zinc-400">
                Chụp đủ 3 thử thách trực tiếp trước khi hết giờ
              </p>
            </div>
          </div>
          <span className="rounded-full border border-ink-900/10 bg-white px-3 py-1 font-mono text-xs font-medium text-ink-700 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200">
            Phiên #{challenge.code}
          </span>
        </div>

        <div className="grid items-start gap-7 lg:grid-cols-12">
          {/* Cột trái trên máy tính: Đơn hàng & 3 bước */}
          <aside className="flex min-w-0 flex-col gap-4 lg:col-span-5">
            {order ? (
              <div className="rounded-2xl border border-ink-900/10 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-zinc-900">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500 dark:text-zinc-400">
                  Đơn hàng đang khiếu nại
                </p>
                <div className="mt-3 flex items-start gap-3">
                  <ProductThumb
                    category={order.category}
                    imageUrl={getOrderImageSrc(order)}
                    alt={order.product}
                    size={60}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-900 dark:text-zinc-100">
                      {order.product}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">
                      {order.shop} · {order.variant}
                    </p>
                    <p className="mt-1 font-mono text-xs text-ink-500 dark:text-zinc-400">
                      {order.id} · {formatVnd(order.totalPrice)}
                    </p>
                  </div>
                </div>
                {claim.description ? (
                  <p className="mt-3 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-700 dark:bg-zinc-800 dark:text-zinc-200">
                    Lỗi mô tả: {claim.description}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="hidden rounded-2xl border border-ink-900/10 bg-white p-4 shadow-xs lg:block dark:border-white/10 dark:bg-zinc-900">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500 dark:text-zinc-400">
                3 thử thách ngẫu nhiên trong phiên
              </p>
              <ol className="mt-3 flex flex-col gap-2.5">
                {steps.map((step, idx) => {
                  const done = slots[idx] !== null;
                  const active = !isReviewMode && idx === activeSlot;
                  return (
                    <li
                      key={step.id}
                      onClick={() => {
                        if (!expired && !submitting) setRetakeSlot(idx);
                      }}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                        active
                          ? "border-captcha bg-captcha-soft/50 dark:border-blue-500 dark:bg-blue-950/40"
                          : done
                            ? "border-good/30 bg-good-soft/40 dark:border-emerald-700/60 dark:bg-emerald-950/35"
                            : "border-ink-900/8 bg-ink-50/70 dark:border-white/10 dark:bg-zinc-800/70"
                      }`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                          done
                            ? "bg-good text-white"
                            : active
                              ? "bg-captcha text-white"
                              : "bg-ink-200 text-ink-700 dark:bg-zinc-700 dark:text-zinc-200"
                        }`}
                      >
                        {done ? <Check size={13} strokeWidth={2.5} /> : idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink-900 dark:text-zinc-100">
                          {step.title}
                        </p>
                        <p className="truncate text-[11px] text-ink-600 dark:text-zinc-300">
                          {step.instruction}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            {isMockApi ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-ink-900/10 bg-white px-4 py-3 text-xs text-ink-600 shadow-xs dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300">
                <span className="font-medium text-ink-800 dark:text-zinc-100">
                  Kịch bản demo AI
                </span>
                {MOCK_SCENARIOS.map((scenario) => (
                  <button
                    key={scenario.id}
                    type="button"
                    onClick={() => claim.setMockScenario(scenario.id)}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      claim.mockScenario === scenario.id
                        ? "bg-ink-950 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-ink-100 text-ink-700 hover:bg-ink-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {scenario.label}
                  </button>
                ))}
              </div>
            ) : null}
          </aside>

          {/* Cột phải: Khung CAPTCHA hiện đại với lớp nền nổi và thẻ checkbox nổi góc trên phải */}
          <div className="min-w-0 lg:col-span-7">
            <div className="relative mx-auto w-full max-w-[600px] pt-3 lg:max-w-none">
              {/* Lớp nền lệch nhẹ tạo chiều sâu */}
              <div
                aria-hidden
                className="absolute inset-x-2 -bottom-2 top-5 hidden rotate-[1deg] rounded-[10px] border border-ink-900/10 bg-ink-100/80 sm:block dark:border-white/10 dark:bg-zinc-800/70"
              />

              {/* Thẻ nổi góc trên phải theo mẫu editorial CAPTCHA */}
              <div className="absolute -top-1 right-2 z-20 flex rotate-[1deg] items-center gap-2 rounded-[5px] border border-ink-900/15 bg-white px-3 py-1.5 shadow-[0_8px_18px_rgba(16,16,15,0.1)] sm:right-3 dark:border-white/15 dark:bg-zinc-800 dark:shadow-[0_8px_18px_rgba(0,0,0,0.45)]">
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded-[2px] border ${
                    allCaptured ? "border-good bg-good text-white" : "border-captcha text-captcha dark:text-blue-300"
                  }`}
                >
                  <Check size={11} strokeWidth={2.75} />
                </span>
                <span className="text-[11px] font-medium text-ink-800 dark:text-zinc-100">
                  {allCaptured ? "Đủ 3/3 ảnh trực tiếp" : "Xác thực thời gian thực"}
                </span>
              </div>

              <section
                aria-label="Khung xác thực ảnh CAPTCHA"
                className="relative z-10 rounded-[8px] border border-ink-900/15 bg-white p-2.5 shadow-[0_18px_40px_-14px_rgba(16,16,15,0.18)] dark:border-white/15 dark:bg-[#141418] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.75)]"
              >
                {/* Header xanh cobalt */}
                <header className="relative overflow-hidden rounded-t-[5px] bg-captcha px-4 pb-4 pt-4 text-white">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-white/85">
                      {isReviewMode
                        ? `Hoàn tất ${CAPTCHA_SLOT_COUNT}/${CAPTCHA_SLOT_COUNT} ảnh xác thực`
                        : `Thử thách ${activeSlot + 1} / ${CAPTCHA_SLOT_COUNT} · Chụp trực tiếp`}
                    </span>

                    <span
                      aria-label="Thời gian còn lại"
                      className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${
                        expired
                          ? "bg-bad text-white"
                          : lowTime
                            ? "bg-warn text-white"
                            : "bg-black/20 text-white"
                      }`}
                    >
                      <Clock size={12} strokeWidth={2} />
                      {now === 0 ? "2:00" : formatRemaining(remaining)}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-xl font-semibold leading-tight tracking-tight sm:text-[22px]">
                        {isReviewMode ? "Kiểm tra lại ảnh đã chụp" : activeStep.title}
                      </h2>
                      <p className="mt-1 text-xs leading-snug text-white/90 sm:text-[13px]">
                        {isReviewMode
                          ? "Bấm vào một ô ảnh nếu muốn chụp lại, sau đó nhấn Xác thực"
                          : activeStep.instruction}
                      </p>
                    </div>

                    <div className="relative h-[74px] w-[74px] shrink-0 overflow-hidden rounded-[5px] border-2 border-white/85 bg-white/15 p-1.5 sm:h-[82px] sm:w-[82px]">
                      <PoseGuide
                        kind={isReviewMode ? "code_angle" : activeStep.guideKind}
                        code={challenge.code}
                        variant="header"
                      />
                      <span className="absolute bottom-0.5 right-1 rounded bg-black/40 px-1 text-[10px] font-medium text-white">
                        {isReviewMode ? "3/3" : "Mẫu"}
                      </span>
                    </div>
                  </div>

                  <div aria-hidden className="absolute bottom-0 left-0 right-0 h-[3px] bg-black/15">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        lowTime ? "bg-[#fde047]" : "bg-white/90"
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </header>

                {/* Camera + Nút chụp bên cạnh */}
                {!isReviewMode ? (
                  <div className="mt-2.5 flex items-stretch gap-2">
                    <div className="relative aspect-[4/3] min-w-0 flex-1 overflow-hidden rounded-[5px] border border-ink-900/12 bg-ink-950 dark:border-white/15">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        controls={false}
                        disablePictureInPicture
                        disableRemotePlayback
                        tabIndex={-1}
                        aria-hidden
                        className={`pointer-events-none h-full w-full select-none object-cover ${
                          camera.status === "ready" ? "" : "invisible"
                        } ${camera.facing === "user" ? "scale-x-[-1]" : ""}`}
                      />
                      {/* Lớp chắn cảm ứng trên iOS để chạm vào khung camera không bung trình phát toàn màn hình */}
                      <div aria-hidden className="absolute inset-0 z-[1] touch-manipulation" />
                      <Viewfinder inset={10} className="z-[2]" />

                      <span className="absolute left-2.5 top-2.5 z-[3] rounded bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                        Ảnh {activeSlot + 1}/{CAPTCHA_SLOT_COUNT} · {activeStep.shortLabel}
                      </span>

                      {camera.status === "ready" ? (
                        <button
                          type="button"
                          onClick={camera.toggleFacing}
                          aria-label="Đổi camera trước hoặc sau"
                          title="Đổi camera"
                          className="absolute right-2.5 top-2.5 z-20 inline-flex h-8 w-8 touch-manipulation items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
                        >
                          <SwitchCamera size={15} strokeWidth={1.75} />
                        </button>
                      ) : null}

                      {flash ? <div className="absolute inset-0 z-10 bg-white/85" /> : null}

                      {camera.status === "starting" ? (
                        <div className="absolute inset-0 z-10 flex items-center justify-center text-xs text-white/70">
                          Đang mở camera…
                        </div>
                      ) : null}

                      {cameraBlocked && !expired ? (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink-950/90 px-4 text-center">
                          <p className="text-xs leading-relaxed text-white/85">
                            {CAMERA_MESSAGES[camera.status as keyof typeof CAMERA_MESSAGES]}
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            <Button
                              variant="inverse"
                              className="h-8 px-3 text-xs"
                              onClick={camera.retry}
                            >
                              Thử lại
                            </Button>
                            {isMockApi ? (
                              <Button
                                variant="ghost"
                                className="h-8 border border-white/25 px-3 text-xs text-white hover:bg-white/10"
                                onClick={handleDemoPhoto}
                                disabled={!canCapture}
                              >
                                Chụp ảnh demo
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <aside
                      aria-label="Điều khiển chụp"
                      className="flex w-[84px] shrink-0 flex-col items-center justify-between rounded-[5px] border border-ink-900/10 bg-ink-50 px-1.5 py-3 sm:w-[100px] dark:border-white/15 dark:bg-zinc-900"
                    >
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="font-mono text-[11px] font-medium text-ink-600 dark:text-zinc-300">
                          {activeSlot + 1}/{CAPTCHA_SLOT_COUNT}
                        </span>
                        <div className="flex items-center gap-1">
                          {steps.map((step, idx) => {
                            const done = slots[idx] !== null;
                            const current = idx === activeSlot;
                            return (
                              <span
                                key={step.id}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  current
                                    ? "bg-captcha ring-2 ring-captcha/25"
                                    : done
                                      ? "bg-good"
                                      : "bg-ink-300 dark:bg-zinc-700"
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-col items-center">
                        <button
                          type="button"
                          aria-label={`Chụp ảnh ${activeSlot + 1}`}
                          onClick={handleShutter}
                          disabled={!canCapture || camera.status !== "ready"}
                          className="inline-flex h-14 w-14 touch-manipulation select-none items-center justify-center rounded-full border-[3px] border-captcha bg-white p-1 shadow-xs transition-transform hover:scale-[1.03] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-zinc-950"
                        >
                          <span className="flex h-full w-full items-center justify-center rounded-full bg-captcha text-white">
                            <Camera size={20} strokeWidth={1.85} />
                          </span>
                        </button>
                        <span className="mt-1.5 text-xs font-medium text-ink-800 dark:text-zinc-100">
                          Chụp ảnh
                        </span>
                      </div>

                      <div className="flex w-full flex-col items-center gap-1">
                        {retakeSlot !== null && allCaptured ? (
                          <button
                            type="button"
                            onClick={() => setRetakeSlot(null)}
                            className="w-full rounded px-1.5 py-1 text-[11px] font-medium text-ink-600 hover:bg-ink-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            Hủy chụp lại
                          </button>
                        ) : isMockApi ? (
                          <button
                            type="button"
                            onClick={handleDemoPhoto}
                            disabled={!canCapture}
                            className="w-full rounded border border-ink-900/12 bg-white px-1.5 py-1 text-[11px] font-medium text-ink-700 hover:bg-ink-100 disabled:opacity-40 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                          >
                            Ảnh demo
                          </button>
                        ) : (
                          <span className="text-[10px] text-ink-400 dark:text-zinc-400">
                            Trực tiếp
                          </span>
                        )}
                      </div>
                    </aside>
                  </div>
                ) : null}

                {/* Lưới 3 ô tổng hợp ảnh CAPTCHA */}
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 bg-white dark:bg-transparent">
                  {steps.map((step, index) => {
                    const photo = slots[index];
                    const isCurrent = !isReviewMode && index === activeSlot;

                    if (photo) {
                      return (
                        <div
                          key={step.id}
                          className={`group relative aspect-square overflow-hidden rounded-[4px] border bg-ink-100 dark:bg-zinc-800 ${
                            isCurrent
                              ? "border-2 border-captcha"
                              : "border-ink-900/12 dark:border-white/15"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh blob cục bộ */}
                          <img
                            src={photo.url}
                            alt={`Ảnh ${index + 1}: ${step.shortLabel}`}
                            onClick={() => {
                              if (!expired && !submitting) setRetakeSlot(index);
                            }}
                            className="h-full w-full cursor-pointer object-cover transition-transform duration-150 group-hover:scale-[1.02]"
                          />

                          <span className="pointer-events-none absolute left-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-captcha text-[11px] font-semibold text-white shadow-xs">
                            {isReviewMode ? <Check size={12} strokeWidth={2.5} /> : index + 1}
                          </span>

                          {!submitting && !expired ? (
                            <div className="absolute right-1.5 top-1.5 flex gap-1">
                              <button
                                type="button"
                                aria-label={`Chụp lại ảnh ${index + 1}`}
                                onClick={() => setRetakeSlot(index)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85"
                              >
                                <RotateCcw size={12} strokeWidth={2} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Xóa ảnh ${index + 1}`}
                                onClick={() => {
                                  claim.removePhoto(index);
                                  setRetakeSlot(index);
                                }}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-bad"
                              >
                                <X size={12} strokeWidth={2} />
                              </button>
                            </div>
                          ) : null}

                          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-black/65 px-2 py-1 text-[10px] text-white">
                            <span className="truncate font-medium">{step.shortLabel}</span>
                            <span className="hidden shrink-0 font-mono text-white/80 sm:inline">
                              {formatTimeStamp(photo.capturedAt)}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={step.id}
                        type="button"
                        disabled={expired || submitting}
                        onClick={() => setRetakeSlot(index)}
                        className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-[4px] border p-2 text-center transition-colors ${
                          isCurrent
                            ? "border-2 border-captcha bg-captcha-soft/45 dark:border-blue-400 dark:bg-blue-950/40"
                            : "border-dashed border-ink-300 bg-ink-50 hover:border-ink-400 dark:border-white/20 dark:bg-zinc-800/80 dark:hover:border-white/40"
                        }`}
                      >
                        <span
                          className={`absolute left-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                            isCurrent
                              ? "bg-captcha text-white"
                              : "bg-ink-200 text-ink-600 dark:bg-zinc-700 dark:text-zinc-200"
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="h-9 w-9">
                          <PoseGuide kind={step.guideKind} code={challenge.code} variant="tile" />
                        </div>
                        <span className="line-clamp-2 text-[11px] font-medium leading-tight text-ink-700 dark:text-zinc-200">
                          {step.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {isReviewMode ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-good/20 bg-good-soft/60 px-3 py-2 text-xs text-ink-800 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-zinc-100">
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck
                        size={15}
                        strokeWidth={1.8}
                        className="shrink-0 text-good dark:text-emerald-400"
                      />
                      <span>
                        Đã chụp liên tiếp {CAPTCHA_SLOT_COUNT}/{CAPTCHA_SLOT_COUNT} ảnh
                        {captureSpanSeconds !== null ? ` trong ${captureSpanSeconds} giây` : ""}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setRetakeSlot(0)}
                      className="font-medium text-captcha hover:underline dark:text-blue-400"
                    >
                      Chụp lại
                    </button>
                  </div>
                ) : null}

                <footer className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-ink-900/8 pt-2.5 dark:border-white/10">
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-2 rounded-[4px] border border-ink-900/12 bg-ink-50 px-2.5 py-1.5 dark:border-white/15 dark:bg-zinc-800">
                      <span
                        aria-hidden
                        className={`inline-flex h-4 w-4 items-center justify-center rounded-[2px] border ${
                          allCaptured
                            ? "border-good bg-good text-white"
                            : "border-ink-400 bg-white dark:border-zinc-500 dark:bg-zinc-900"
                        }`}
                      >
                        {allCaptured ? <Check size={11} strokeWidth={3} /> : null}
                      </span>
                      <span className="text-xs font-medium text-ink-800 dark:text-zinc-200">
                        {allCaptured
                          ? "Đủ ảnh trực tiếp"
                          : `Đã chụp ${photos.length}/${CAPTCHA_SLOT_COUNT}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleRenew}
                      disabled={renewing || submitting}
                      aria-label="Đổi thử thách mới"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-ink-600 hover:bg-ink-100 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <RotateCw
                        size={16}
                        strokeWidth={1.75}
                        className={renewing ? "animate-spin" : ""}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowInfo((prev) => !prev)}
                      aria-label="Thông tin xác thực"
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-[4px] ${
                        showInfo
                          ? "bg-captcha-soft text-captcha dark:bg-blue-950/60 dark:text-blue-300"
                          : "text-ink-600 hover:bg-ink-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <Info size={16} strokeWidth={1.75} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!canSubmit}
                    className="inline-flex h-10 items-center justify-center rounded-[5px] bg-captcha px-5 text-sm font-medium text-white transition-colors hover:bg-captcha-strong disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {submitting ? "Đang xác thực…" : "Xác thực"}
                  </button>
                </footer>

                {showInfo ? (
                  <p className="mt-2 rounded-[5px] bg-ink-50 px-3 py-2 text-xs leading-relaxed text-ink-600 dark:bg-zinc-800/90 dark:text-zinc-300">
                    Hệ thống yêu cầu chụp 3 ảnh ngẫu nhiên trực tiếp trong vòng 120 giây. Kết quả
                    thẩm định sẽ được chuyển ngay cho Người bán xử lý hoàn tiền.
                  </p>
                ) : null}

                {expired ? (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-[8px] bg-white/95 px-6 text-center backdrop-blur-[2px] dark:bg-zinc-950/92">
                    <p className="text-base font-semibold text-ink-900 dark:text-zinc-50">
                      Thử thách CAPTCHA đã hết hạn
                    </p>
                    <p className="max-w-xs text-xs leading-relaxed text-ink-600 dark:text-zinc-300">
                      Các ảnh cần được chụp và gửi trong vòng 2 phút. Hãy lấy thử thách mới để tiếp
                      tục
                    </p>
                    <button
                      type="button"
                      onClick={handleRenew}
                      disabled={renewing}
                      className="inline-flex h-10 items-center justify-center rounded-[5px] bg-captcha px-5 text-sm font-medium text-white hover:bg-captcha-strong disabled:opacity-50"
                    >
                      {renewing ? "Đang tạo…" : "Nhận thử thách mới"}
                    </button>
                  </div>
                ) : null}

                {submitting ? (
                  <div className="absolute inset-0 z-10 flex flex-col justify-center gap-4 rounded-[8px] bg-ink-950/92 px-7 text-white">
                    <p className="flex items-center gap-2 text-base font-medium">
                      <LoaderCircle size={18} strokeWidth={1.75} className="animate-spin" />
                      {pollStatus
                        ? "Hệ thống đang phân tích ảnh"
                        : "Đang xác thực 3 ảnh CAPTCHA"}
                    </p>
                    <p className="text-xs text-white/75">
                      {pollStatus
                        ? `Đang kiểm tra kết quả từ máy chủ (lần ${pollStatus.attempt}/${pollStatus.maxAttempts}). Bạn có thể chờ ở trang này`
                        : "5 tín hiệu AI đang chạy song song"}
                    </p>
                    <ul className="flex flex-col gap-2 text-sm text-white/85">
                      {SIGNAL_STEPS.map((stepName) => (
                        <li key={stepName} className="flex items-center gap-2.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-captcha" />
                          {stepName}
                        </li>
                      ))}
                    </ul>
                    <div>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-8 border border-white/25 px-3 text-xs text-white hover:bg-white/10"
                        onClick={handleCancelSubmit}
                      >
                        Hủy gửi
                      </Button>
                    </div>
                  </div>
                ) : null}
              </section>
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-4 flex items-center gap-3 rounded-xl border border-bad/20 bg-bad-soft px-3.5 py-2.5 text-sm text-bad dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300"
              >
                <div className="min-w-0 flex-1">
                  <p>{error.message}</p>
                  {error.requestId ? (
                    <p className="mt-0.5 font-mono text-[11px] opacity-80">
                      Mã tra cứu: {error.requestId}
                    </p>
                  ) : null}
                </div>
                {error.canRenew && !expired ? (
                  <Button
                    variant="secondary"
                    className="h-8 shrink-0 px-3"
                    onClick={handleRenew}
                    disabled={renewing}
                  >
                    {renewing ? "Đang tạo…" : "Mã mới"}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
