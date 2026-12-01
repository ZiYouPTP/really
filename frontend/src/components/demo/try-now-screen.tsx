"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, ImageOff, Play, ShieldAlert, Sparkles } from "lucide-react";
import { ReallyWordmark } from "@/components/brand/really-wordmark";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { PhotoEvidence } from "@/components/result/photo-evidence";
import { SignalList } from "@/components/result/signal-list";
import { VERDICT_STYLE } from "@/components/result/verdict";
import { ErrorStateCard, InlineErrorNotice, LoadingStateCard } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { MockBadge } from "@/components/ui/mock-badge";
import { formatApiErrorDisplay } from "@/lib/api/client";
import { listDemoCases, verifyDemoCase } from "@/lib/api/demo-api";
import type { Claim, DemoCase, RecommendedAction } from "@/lib/api/types";
import { ROLE_HOME } from "@/lib/auth";
import { useClaim } from "@/lib/claim-store";

const ACTION_LABEL: Record<RecommendedAction, string> = {
  REFUND: "Hoàn tiền tự động",
  REQUEST_MORE_PHOTOS: "Yêu cầu bổ sung ảnh",
  HUMAN_REVIEW: "Kiểm tra thủ công",
};

export function TryNowScreen() {
  const { currentUser } = useClaim();

  const [cases, setCases] = useState<DemoCase[]>([]);
  const [loadingCases, setLoadingCases] = useState(true);
  const [casesError, setCasesError] = useState<unknown>(null);
  const [selectedCaseId, setSelectedCaseId] = useState("");

  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<{
    message: string;
    requestId?: string;
    retryAfterSeconds?: number;
  } | null>(null);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [evaluatedCase, setEvaluatedCase] = useState<DemoCase | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listDemoCases(controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        setCases(list);
        setSelectedCaseId((prev) => prev || list[0]?.caseId || "");
        setCasesError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setCasesError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingCases(false);
        }
      });
    return () => controller.abort();
  }, []);

  const handleReloadCases = useCallback(async () => {
    setLoadingCases(true);
    setCasesError(null);
    try {
      const list = await listDemoCases();
      setCases(list);
      setSelectedCaseId((prev) => prev || list[0]?.caseId || "");
    } catch (err) {
      setCasesError(err);
    } finally {
      setLoadingCases(false);
    }
  }, []);

  const selectedCase = cases.find((item) => item.caseId === selectedCaseId) ?? cases[0] ?? null;

  async function handleRunVerify(target: DemoCase) {
    if (verifying) return;
    setSelectedCaseId(target.caseId);
    setVerifyError(null);
    setVerifying(true);
    try {
      const res = await verifyDemoCase(target.caseId);
      setClaim(res);
      setEvaluatedCase(target);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể chạy thẩm định AI cho ca mẫu này");
      setVerifyError({
        message: info.message,
        requestId: info.requestId,
        retryAfterSeconds: info.retryAfterSeconds,
      });
    } finally {
      setVerifying(false);
    }
  }

  const result = claim?.result ?? null;
  const verdictStyle = result ? VERDICT_STYLE[result.verdict] : null;
  const VerdictIcon = verdictStyle?.icon;

  const workspaceHref = currentUser ? ROLE_HOME[currentUser.role] : "/";
  const workspaceLabel = currentUser ? "Quay lại workspace" : "Đăng nhập demo";

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 w-full border-b border-ink-900/8 bg-white/85 backdrop-blur-md transition-colors dark:border-white/10 dark:bg-zinc-950/85">
        <div className="flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 xl:px-14">
          <div className="flex items-center gap-3">
            <Link href={workspaceHref} className="flex items-center gap-2.5">
              <ReallyWordmark size="nav" />
            </Link>
            <span className="hidden rounded-full border border-captcha/25 bg-captcha-soft px-2.5 py-0.5 text-[11px] font-medium text-captcha sm:inline-flex dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300">
              Dùng thử công khai · Không cần đăng nhập
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <div className="hidden sm:block">
              <MockBadge />
            </div>
            <Link
              href={workspaceHref}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-900/12 bg-white px-3.5 text-xs font-medium text-ink-800 transition-colors hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <span>{workspaceLabel}</span>
              <ArrowRight size={13} strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <section className="rounded-xl border border-ink-900/8 bg-white p-5 sm:p-6 dark:border-white/10 dark:bg-zinc-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-captcha dark:text-blue-400">
                <Sparkles size={14} />
                Trải nghiệm thẩm định ảnh AI trực tiếp
              </p>
              <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-ink-950 sm:text-2xl dark:text-zinc-50">
                Chọn ca mẫu để kiểm tra 5 tín hiệu xác thực
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-zinc-300">
                Mỗi lần bấm chạy sẽ gửi trọn bộ 3 ảnh của ca mẫu qua đúng quy trình thẩm định AI
                mà không làm thay đổi trạng thái đơn hàng. Kết luận chỉ hiển thị sau khi mô hình
                chấm điểm xong.
              </p>
            </div>
          </div>

          {loadingCases ? (
            <div className="mt-5">
              <LoadingStateCard label="Đang tải danh sách các bộ ảnh ca mẫu…" />
            </div>
          ) : casesError ? (
            <div className="mt-5">
              <ErrorStateCard
                error={casesError}
                fallback="Không tải được danh sách ca mẫu"
                onRetry={handleReloadCases}
              />
            </div>
          ) : cases.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-ink-900/15 p-6 text-center text-sm text-ink-500 dark:border-white/15 dark:text-zinc-400">
              Chưa có ca mẫu nào được cấu hình trên máy chủ
            </div>
          ) : (
            <>
              <div className="mt-5 grid gap-3.5 md:grid-cols-3">
                {cases.map((item) => {
                  const active = selectedCase?.caseId === item.caseId;
                  return (
                    <button
                      key={item.caseId}
                      type="button"
                      onClick={() => setSelectedCaseId(item.caseId)}
                      className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-colors ${
                        active
                          ? "border-ink-950 bg-ink-50/70 dark:border-zinc-200 dark:bg-zinc-800/80"
                          : "border-ink-900/10 bg-white hover:border-ink-900/25 dark:border-white/12 dark:bg-zinc-950/60 dark:hover:border-white/25"
                      }`}
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-ink-900/6 bg-ink-100 dark:border-white/10 dark:bg-zinc-800">
                        {item.thumbnailUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element -- ảnh thumbnail ca demo */
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-ink-400 dark:text-zinc-500">
                            <ImageOff size={24} strokeWidth={1.5} />
                          </div>
                        )}
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 font-mono text-[11px] font-medium text-white">
                          {item.orderId}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-sm font-semibold text-ink-950 dark:text-zinc-50">
                            {item.title}
                          </h2>
                          <span
                            className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full border ${
                              active
                                ? "border-ink-950 bg-ink-950 dark:border-zinc-100 dark:bg-zinc-100"
                                : "border-ink-300 bg-transparent dark:border-zinc-600"
                            }`}
                          />
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-600 dark:text-zinc-300">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedCase ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-900/8 pt-4 dark:border-white/10">
                  <div className="text-xs text-ink-600 dark:text-zinc-300">
                    Đang chọn:{" "}
                    <span className="font-semibold text-ink-950 dark:text-zinc-50">
                      {selectedCase.title}
                    </span>{" "}
                    <span className="font-mono text-ink-500 dark:text-zinc-400">
                      ({selectedCase.orderId})
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="lg"
                    disabled={verifying}
                    onClick={() => handleRunVerify(selectedCase)}
                  >
                    <Play size={15} strokeWidth={1.75} />
                    {verifying ? "Đang thẩm định AI…" : "Chạy thẩm định AI"}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </section>

        {verifyError ? (
          <div className="mt-5">
            <InlineErrorNotice
              message={
                verifyError.retryAfterSeconds
                  ? `${verifyError.message} (thử lại sau ${verifyError.retryAfterSeconds} giây)`
                  : verifyError.message
              }
              requestId={verifyError.requestId}
            />
          </div>
        ) : null}

        {verifying ? (
          <div className="mt-5">
            <LoadingStateCard label="Đang gửi 3 ảnh ca mẫu sang mô hình AI thẩm định 5 tín hiệu…" />
          </div>
        ) : null}

        {result && verdictStyle && VerdictIcon && !verifying ? (
          <section className="mt-6 space-y-5">
            <div
              className={`rounded-xl border p-5 sm:p-6 ${verdictStyle.soft} ${verdictStyle.border}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${verdictStyle.text}`}>
                      <VerdictIcon size={18} strokeWidth={1.85} />
                      {verdictStyle.label}
                    </span>
                    <span className="rounded-full border border-ink-900/10 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-ink-700 dark:border-white/15 dark:bg-zinc-900/80 dark:text-zinc-200">
                      Ca mẫu: {evaluatedCase?.title ?? claim?.orderId}
                    </span>
                    {claim?.claimId ? (
                      <span className="font-mono text-[11px] text-ink-500 dark:text-zinc-400">
                        {claim.claimId}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-ink-950 sm:text-xl dark:text-zinc-50">
                    {result.summary}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-700 dark:text-zinc-200">
                    {result.explanation}
                  </p>
                </div>

                <div className="shrink-0 rounded-xl border border-ink-900/10 bg-white/90 px-4 py-3 text-right dark:border-white/15 dark:bg-zinc-950/80">
                  <p className="text-[11px] font-medium text-ink-500 dark:text-zinc-400">
                    Điểm tin cậy
                  </p>
                  <p className={`mt-0.5 font-mono text-2xl font-bold tabular-nums ${verdictStyle.text}`}>
                    {result.score}
                    <span className="text-sm font-normal text-ink-400 dark:text-zinc-500">
                      /100
                    </span>
                  </p>
                  {typeof claim?.latencyMs === "number" ? (
                    <p className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-ink-500 dark:text-zinc-400">
                      <Clock size={11} />
                      {claim.latencyMs} ms
                    </p>
                  ) : null}
                </div>
              </div>

              {result.verdict === "SUSPECTED_FAKE" ? (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-bad/25 bg-white/85 px-3.5 py-2.5 text-xs text-bad dark:border-red-800/60 dark:bg-zinc-950/75 dark:text-red-300">
                  <ShieldAlert size={15} className="mt-0.5 shrink-0" />
                  <span>
                    Kết luận từ AI chỉ mang tính gợi ý — khi điểm ở ngưỡng nghi ảnh giả, đội vận
                    hành và người bán nên kiểm tra thủ công trước khi chốt từ chối
                  </span>
                </div>
              ) : null}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-ink-900/10 bg-white/85 p-3 dark:border-white/10 dark:bg-zinc-950/75">
                  <p className="text-[11px] font-medium text-ink-500 dark:text-zinc-400">
                    Hành động AI đề xuất
                  </p>
                  <p className="mt-1 text-sm font-medium text-ink-900 dark:text-zinc-100">
                    {ACTION_LABEL[result.recommended_action]}
                  </p>
                </div>
                <div className="rounded-lg border border-ink-900/10 bg-white/85 p-3 dark:border-white/10 dark:bg-zinc-950/75">
                  <p className="text-[11px] font-medium text-ink-500 dark:text-zinc-400">
                    Mẫu phản hồi gợi ý cho người bán
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-700 dark:text-zinc-300">
                    {result.suggested_reply}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-7">
                <h3 className="text-xs font-medium text-ink-500 dark:text-zinc-400">
                  Ảnh bằng chứng &amp; vùng AI đánh dấu
                </h3>
                <PhotoEvidence
                  photos={[]}
                  savedSnapshots={claim?.evidencePhotos ?? []}
                  signals={result.signals}
                  steps={[]}
                />
              </div>

              <div className="space-y-2.5 lg:col-span-5">
                <h3 className="text-xs font-medium text-ink-500 dark:text-zinc-400">
                  Chi tiết 5 tín hiệu đánh giá
                </h3>
                <SignalList signals={result.signals} />
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
