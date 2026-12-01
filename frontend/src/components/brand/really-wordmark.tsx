// Biểu trưng chữ REALLY! dùng font công nghệ sắc nét Chakra Petch với góc ngắm tối giản.

type Size = "nav" | "sidebar" | "hero";

export function ReallyWordmark({
  size = "nav",
  className = "",
}: {
  size?: Size;
  className?: string;
}) {
  if (size === "hero") {
    return (
      <span className={`relative inline-flex items-center gap-1.5 select-none ${className}`}>
        <span
          aria-hidden
          className="absolute -left-2.5 -top-1.5 h-3 w-3 border-l-2 border-t-2 border-ink-950/35 dark:border-zinc-100/40"
        />
        <span className="font-display text-4xl font-bold tracking-[0.02em] text-ink-950 dark:text-zinc-50 sm:text-5xl 2xl:text-[58px] 2xl:leading-none">
          REALLY
        </span>
        <span className="inline-flex -translate-y-0.5 rotate-[6deg] items-center justify-center rounded-xl bg-captcha px-2 py-0.5 font-display text-3xl font-bold leading-none text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.55)] sm:text-4xl 2xl:text-[46px]">
          !
        </span>
        <span
          aria-hidden
          className="absolute -bottom-1.5 -right-2.5 h-3 w-3 border-b-2 border-r-2 border-captcha/60 dark:border-blue-400/70"
        />
      </span>
    );
  }

  if (size === "sidebar") {
    return (
      <span className={`inline-flex items-center gap-1 select-none ${className}`}>
        <span className="font-display text-2xl font-bold tracking-[0.02em] text-ink-950 dark:text-zinc-50">
          REALLY
        </span>
        <span className="inline-flex rotate-[6deg] items-center justify-center rounded-md bg-captcha px-1.5 py-0.5 font-display text-lg font-bold leading-none text-white">
          !
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-0.5 select-none ${className}`}>
      <span className="font-display text-xl font-bold tracking-[0.02em] text-ink-950 dark:text-zinc-50">
        REALLY
      </span>
      <span className="inline-flex rotate-[6deg] items-center justify-center rounded-md bg-captcha px-1.5 py-0.5 font-display text-sm font-bold leading-none text-white">
        !
      </span>
    </span>
  );
}
