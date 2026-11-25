import { ImageOff } from "lucide-react";
import { Viewfinder } from "@/components/ui/viewfinder";
import type { CapturedPhoto, Region, Signal } from "@/lib/api/types";
import { STATUS_STYLE } from "./verdict";

type Marker = Region & { n: number; status: Signal["status"] };

export function PhotoEvidence({ photos, signals }: { photos: CapturedPhoto[]; signals: Signal[] }) {
  const markers: Marker[] = signals
    .flatMap((signal) => (signal.regions ?? []).map((region) => ({ ...region, status: signal.status })))
    .map((region, i) => ({ ...region, n: i + 1 }));

  if (photos.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-ink-900/15 p-4 text-sm text-ink-500">
        <ImageOff size={18} strokeWidth={1.5} className="shrink-0" />
        Ảnh chỉ được giữ trong phiên chụp. Tải lại trang nên không còn ảnh để hiển thị
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {photos.map((photo, index) => (
          <figure key={photo.url} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-ink-200">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh blob cục bộ */}
            <img src={photo.url} alt={`Ảnh khiếu nại ${index + 1}`} className="h-full w-full object-cover" />
            <Viewfinder inset={8} />
            {markers
              .filter((m) => m.image_index === index)
              .map((m) => (
                <span
                  key={m.n}
                  style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%` }}
                  className={`absolute rounded-md border-2 ${STATUS_STYLE[m.status].box}`}
                >
                  <span className="absolute -left-2 -top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink-950 text-[11px] font-medium text-white">
                    {m.n}
                  </span>
                </span>
              ))}
            <figcaption className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">
              Ảnh {index + 1}
              {photo.source === "demo" ? " · demo" : ""}
            </figcaption>
          </figure>
        ))}
      </div>
      {markers.length > 0 ? (
        <ol className="mt-3 flex flex-col gap-1.5 text-sm text-ink-700">
          {markers.map((m) => (
            <li key={m.n} className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-950 text-[11px] font-medium text-white">
                {m.n}
              </span>
              <span>
                {m.note}
                <span className="text-ink-400"> · ảnh {m.image_index + 1}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
