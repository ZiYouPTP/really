import { ImageOff } from "lucide-react";
import { Viewfinder } from "@/components/ui/viewfinder";
import type { CaptchaStep, CapturedPhoto, Region, Signal } from "@/lib/api/types";
import type { ClaimEvidenceSnapshot } from "@/lib/claim-store";
import { STATUS_STYLE } from "./verdict";

type Marker = Region & { n: number; status: Signal["status"] };

export function PhotoEvidence({
  photos,
  signals,
  steps = [],
  savedSnapshots = [],
}: {
  photos: CapturedPhoto[];
  signals: Signal[];
  steps?: CaptchaStep[];
  savedSnapshots?: ClaimEvidenceSnapshot[];
}) {
  const markers: Marker[] = signals
    .flatMap((signal) =>
      (signal.regions ?? []).map((region) => ({ ...region, status: signal.status })),
    )
    .map((region, i) => ({ ...region, n: i + 1 }));

  const items =
    photos.length > 0
      ? photos.map((p, index) => ({
          url: p.url,
          label: steps[index]?.shortLabel ?? `Ảnh ${index + 1}`,
          isDemo: p.source === "demo",
        }))
      : savedSnapshots.map((s) => ({
          url: s.url,
          label: s.label,
          isDemo: false,
        }));

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-ink-900/15 bg-white p-4 text-sm text-ink-500 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-400">
        <ImageOff size={18} strokeWidth={1.5} className="shrink-0" />
        Ảnh chỉ được giữ trong phiên chụp. Tải lại trang nên không còn ảnh để hiển thị
      </div>
    );
  }

  const gridCols = items.length >= 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2";

  return (
    <div>
      <div className={`grid ${gridCols} gap-2.5`}>
        {items.map((item, index) => (
          <figure
            key={`${item.url.slice(0, 48)}-${index}`}
            className="relative aspect-square overflow-hidden rounded-lg border border-ink-900/8 bg-ink-200 dark:border-white/15 dark:bg-zinc-800"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh blob hoặc data url cục bộ */}
            <img
              src={item.url}
              alt={`Ảnh khiếu nại ${index + 1}`}
              className="h-full w-full object-cover"
            />
            <Viewfinder inset={8} />
            {markers
              .filter((m) => m.image_index === index)
              .map((m) => (
                <span
                  key={m.n}
                  style={{
                    left: `${m.x * 100}%`,
                    top: `${m.y * 100}%`,
                    width: `${m.w * 100}%`,
                    height: `${m.h * 100}%`,
                  }}
                  className={`absolute rounded-md border-2 ${STATUS_STYLE[m.status].box}`}
                >
                  <span className="absolute -left-2 -top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink-950 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950">
                    {m.n}
                  </span>
                </span>
              ))}
            <figcaption className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-2 py-1 text-[11px] text-white">
              Ảnh {index + 1} · {item.label}
              {item.isDemo ? " (demo)" : ""}
            </figcaption>
          </figure>
        ))}
      </div>
      {markers.length > 0 ? (
        <ol className="mt-3 flex flex-col gap-1.5 text-sm text-ink-700 dark:text-zinc-200">
          {markers.map((m) => (
            <li key={m.n} className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-950 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950">
                {m.n}
              </span>
              <span>
                {m.note}
                <span className="text-ink-400 dark:text-zinc-400"> · ảnh {m.image_index + 1}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
