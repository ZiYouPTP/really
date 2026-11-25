"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Hand, LoaderCircle, PenLine, ScanLine, X } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Viewfinder } from "@/components/ui/viewfinder";
import { createChallenge, isMockApi, verifyClaim } from "@/lib/api/client";
import { MOCK_SCENARIOS } from "@/lib/api/mock";
import { ApiError, type CapturedPhoto, type Challenge } from "@/lib/api/types";
import { useClaim } from "@/lib/claim-store";
import { createDemoPhoto } from "./demo-photo";
import { useCamera, type CameraStatus } from "./use-camera";
import { formatRemaining, useNow } from "./use-now";

const REQUIRED_PHOTOS = 2;
const MAX_PHOTOS = 3;

const STEP_LABELS = [
  "Ảnh 1 · đúng theo thử thách",
  "Ảnh 2 · góc khác, thấy rõ chỗ hỏng",
  "Ảnh 3 · không bắt buộc",
];

const SIGNAL_STEPS = [
  "Đúng thử thách",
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

export function CaptureScreen() {
  const { challenge, orderId } = useClaim();

  if (!challenge || !orderId) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-ink-600">Chưa có thử thách nào. Hãy tạo khiếu nại trước</p>
        <LinkButton href="/khieu-nai">Tạo khiếu nại</LinkButton>
      </main>
    );
  }

  return <CaptureView challenge={challenge} orderId={orderId} />;
}

function CaptureView({ challenge, orderId }: { challenge: Challenge; orderId: string }) {
  const router = useRouter();
  const claim = useClaim();
  const { photos } = claim;

  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef);
  const now = useNow();

  const [flash, setFlash] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [error, setError] = useState<{ message: string; canRenew: boolean } | null>(null);

  const expiresAt = Date.parse(challenge.expires_at);
  const remaining = now === 0 ? 120_000 : expiresAt - now;
  const expired = now !== 0 && remaining <= 0;
  const lowTime = !expired && remaining <= 30_000;
  const canCapture = !expired && !submitting && photos.length < MAX_PHOTOS;
  const canSubmit = !expired && !submitting && photos.length >= REQUIRED_PHOTOS;
  const stepLabel = STEP_LABELS[Math.min(photos.length, MAX_PHOTOS - 1)];

  function pushPhoto(blob: Blob, source: CapturedPhoto["source"]) {
    claim.addPhoto({
      blob,
      url: URL.createObjectURL(blob),
      capturedAt: new Date().toISOString(),
      source,
    });
  }

  async function handleShutter() {
    if (!canCapture) return;
    const blob = await camera.capture();
    if (!blob) return;
    setFlash(true);
    setTimeout(() => setFlash(false), 160);
    pushPhoto(blob, "camera");
  }

  async function handleDemoPhoto() {
    if (!canCapture || !challenge) return;
    const blob = await createDemoPhoto(challenge.code, photos.length);
    if (blob) pushPhoto(blob, "demo");
  }

  async function handleRenew() {
    if (!orderId) return;
    setRenewing(true);
    setError(null);
    try {
      claim.renewChallenge(await createChallenge(orderId));
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : "Không tạo được thử thách mới",
        canRenew: true,
      });
    } finally {
      setRenewing(false);
    }
  }

  async function handleSubmit() {
    if (!canSubmit || !challenge || !orderId) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await verifyClaim(
        {
          challengeId: challenge.challenge_id,
          orderId,
          description: claim.description,
          photos,
        },
        claim.mockScenario,
      );
      claim.setResult(result);
      router.push("/khieu-nai/ket-qua");
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError && err.code === "challenge_expired") {
        setError({ message: "Thử thách đã hết hạn trước khi gửi. Nhận thử thách mới để chụp lại", canRenew: true });
      } else {
        setError({
          message: err instanceof ApiError ? err.message : "Gửi ảnh không thành công. Thử lại",
          canRenew: false,
        });
      }
    }
  }

  const cameraBlocked = camera.status !== "ready" && camera.status !== "starting";

  return (
    <div className="fixed inset-0 bg-ink-950 text-white">
      <div className="mx-auto flex h-dvh w-full max-w-md flex-col">
        {/* Thanh trên */}
        <header className="flex h-14 shrink-0 items-center gap-2 px-4">
          <Link
            href="/khieu-nai"
            aria-label="Quay lại khiếu nại"
            className="-ml-2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Chụp xác thực</p>
            <p className="font-mono text-xs text-white/50">{orderId}</p>
          </div>
          <span
            aria-label="Thời gian còn lại"
            className={`rounded-full px-3 py-1 font-mono text-sm tabular-nums ${
              expired ? "bg-bad text-white" : lowTime ? "bg-warn text-white" : "bg-white/10 text-white"
            }`}
          >
            {now === 0 ? "–:––" : formatRemaining(remaining)}
          </span>
        </header>

        {/* Thử thách */}
        <section aria-label="Thử thách" className="mx-4 shrink-0 rounded-2xl bg-white/[0.06] p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-white/60">Viết mã này lên giấy</p>
            <span className="rounded-lg bg-white px-3 py-1 font-mono text-2xl tracking-[0.3em] text-ink-950">
              {challenge.code}
            </span>
          </div>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            <li className="flex items-center gap-2.5">
              <PenLine size={16} strokeWidth={1.5} className="shrink-0 text-white/50" />
              Đặt tờ giấy cạnh sản phẩm
            </li>
            <li className="flex items-center gap-2.5">
              <Hand size={16} strokeWidth={1.5} className="shrink-0 text-white/50" />
              {challenge.gesture}
            </li>
            <li className="flex items-center gap-2.5">
              <ScanLine size={16} strokeWidth={1.5} className="shrink-0 text-white/50" />
              {challenge.angle}
            </li>
          </ul>
        </section>

        {/* Khung camera */}
        <div className="relative mx-4 mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`h-full w-full object-cover ${camera.status === "ready" ? "" : "invisible"}`}
          />
          <Viewfinder inset={14} />
          <span className="absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-3 py-1 text-xs">
            {stepLabel}
          </span>
          {flash ? <div className="absolute inset-0 bg-white/80" /> : null}

          {camera.status === "starting" ? (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-white/60">
              Đang mở camera…
            </div>
          ) : null}

          {cameraBlocked && !expired ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
              <p className="text-sm leading-relaxed text-white/80">
                {CAMERA_MESSAGES[camera.status as keyof typeof CAMERA_MESSAGES]}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="inverse" onClick={camera.retry}>
                  Thử lại
                </Button>
                {isMockApi ? (
                  <Button variant="ghost" className="text-white hover:bg-white/10" onClick={handleDemoPhoto} disabled={!canCapture}>
                    Dùng ảnh demo
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {expired ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ink-950/85 px-8 text-center">
              <p className="text-base font-medium">Thử thách đã hết hạn</p>
              <p className="text-sm leading-relaxed text-white/70">
                Ảnh phải được chụp trong 2 phút sau khi nhận mã. Nhận mã mới để chụp lại
              </p>
              <Button variant="inverse" onClick={handleRenew} disabled={renewing}>
                {renewing ? "Đang tạo…" : "Nhận thử thách mới"}
              </Button>
            </div>
          ) : null}

          {submitting ? (
            <div className="absolute inset-0 flex flex-col justify-center gap-4 bg-ink-950/90 px-8">
              <p className="flex items-center gap-2 text-base font-medium">
                <LoaderCircle size={18} strokeWidth={1.75} className="animate-spin" />
                Đang thẩm định
              </p>
              <p className="text-sm text-white/60">5 bước kiểm tra chạy song song</p>
              <ul className="flex flex-col gap-2 text-sm text-white/80">
                {SIGNAL_STEPS.map((step) => (
                  <li key={step} className="flex items-center gap-2.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
                    {step}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        {error ? (
          <div role="alert" className="mx-4 mt-3 flex items-center gap-3 rounded-xl bg-bad/20 p-3 text-sm text-white">
            <p className="flex-1">{error.message}</p>
            {error.canRenew && !expired ? (
              <Button variant="inverse" className="h-8 shrink-0 px-3" onClick={handleRenew} disabled={renewing}>
                {renewing ? "Đang tạo…" : "Mã mới"}
              </Button>
            ) : null}
          </div>
        ) : null}

        {/* Thanh dưới */}
        <div className="grid shrink-0 grid-cols-3 items-center px-4 py-4">
          <div className="flex gap-2">
            {Array.from({ length: REQUIRED_PHOTOS }, (_, i) => photos[i]).map((photo, i) =>
              photo ? (
                <div key={photo.url} className="relative h-12 w-12 overflow-hidden rounded-lg ring-1 ring-white/30">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh blob cục bộ */}
                  <img src={photo.url} alt={`Ảnh ${i + 1} đã chụp`} className="h-full w-full object-cover" />
                  {!submitting ? (
                    <button
                      type="button"
                      aria-label={`Xóa ảnh ${i + 1}`}
                      onClick={() => claim.removePhoto(i)}
                      className="absolute right-0.5 top-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70"
                    >
                      <X size={12} strokeWidth={2} />
                    </button>
                  ) : null}
                </div>
              ) : (
                <div
                  key={`slot-${i}`}
                  className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-white/25 text-xs text-white/40"
                >
                  {i + 1}
                </div>
              ),
            )}
            {photos.length > REQUIRED_PHOTOS ? (
              <span className="self-end text-xs text-white/50">+{photos.length - REQUIRED_PHOTOS}</span>
            ) : null}
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              aria-label="Chụp ảnh"
              onClick={handleShutter}
              disabled={!canCapture || camera.status !== "ready"}
              className="inline-flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white/90 transition-transform active:scale-95 disabled:opacity-30"
            >
              <span className="h-14 w-14 rounded-full bg-white" />
            </button>
          </div>

          <div className="flex justify-end">
            <Button onClick={handleSubmit} disabled={!canSubmit}>
              Gửi
            </Button>
          </div>
        </div>

        {isMockApi ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-white/10 px-4 py-3 text-xs text-white/60">
            <span>Giả lập</span>
            {MOCK_SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                onClick={() => claim.setMockScenario(scenario.id)}
                className={`rounded-full px-2.5 py-1 ${
                  claim.mockScenario === scenario.id ? "bg-white text-ink-950" : "bg-white/10 text-white/80"
                }`}
              >
                {scenario.label}
              </button>
            ))}
            {camera.status === "ready" ? (
              <button type="button" onClick={handleDemoPhoto} disabled={!canCapture} className="ml-auto underline underline-offset-2 disabled:opacity-40">
                Ảnh demo
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
