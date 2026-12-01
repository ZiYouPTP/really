import { BatteryCharging, Coffee, Flower2, Headphones, Shirt } from "lucide-react";
import type { OrderCategory } from "@/lib/orders";

const TONE: Record<OrderCategory, { bg: string; fg: string }> = {
  cup: { bg: "bg-[#ebf2f3] dark:bg-cyan-950/50", fg: "text-[#2d5d66] dark:text-cyan-300" },
  pants: { bg: "bg-[#eceef2] dark:bg-slate-800", fg: "text-[#475569] dark:text-slate-300" },
  shirt: { bg: "bg-[#f4f1ea] dark:bg-stone-800", fg: "text-[#6b5d47] dark:text-stone-300" },
  powerbank: { bg: "bg-[#e8f2f8] dark:bg-sky-950/50", fg: "text-[#1e6091] dark:text-sky-300" },
  flower: { bg: "bg-[#f8ecee] dark:bg-rose-950/50", fg: "text-[#9f3344] dark:text-rose-300" },
  headphones: { bg: "bg-[#ebebec] dark:bg-zinc-800", fg: "text-[#27272a] dark:text-zinc-300" },
};

function PantsGlyph({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 3h12l1 18h-5l-2-10-2 10H5L6 3z" />
      <path d="M6 7h12" />
    </svg>
  );
}

export function ProductThumb({
  category,
  imageUrl,
  alt = "Ảnh sản phẩm",
  size = 56,
}: {
  category: OrderCategory;
  imageUrl?: string;
  alt?: string;
  size?: number;
}) {
  if (imageUrl) {
    return (
      <span
        style={{ width: size, height: size }}
        className="inline-flex shrink-0 overflow-hidden rounded-lg border border-ink-900/10 bg-ink-100 dark:border-white/15 dark:bg-zinc-800"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh upload cục bộ */}
        <img src={imageUrl} alt={alt} className="h-full w-full object-cover" />
      </span>
    );
  }

  const tone = TONE[category];
  const iconSize = Math.round(size * 0.44);

  const renderGlyph = () => {
    if (category === "pants") return <PantsGlyph size={iconSize} />;
    if (category === "cup") return <Coffee size={iconSize} strokeWidth={1.5} />;
    if (category === "shirt") return <Shirt size={iconSize} strokeWidth={1.5} />;
    if (category === "powerbank") return <BatteryCharging size={iconSize} strokeWidth={1.5} />;
    if (category === "flower") return <Flower2 size={iconSize} strokeWidth={1.5} />;
    return <Headphones size={iconSize} strokeWidth={1.5} />;
  };

  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-ink-900/6 dark:border-white/10 ${tone.bg} ${tone.fg}`}
    >
      {renderGlyph()}
    </span>
  );
}
