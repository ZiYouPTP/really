import type { CaptchaGuideKind } from "@/lib/api/types";

type Props = {
  kind: CaptchaGuideKind;
  code?: string;
  variant?: "header" | "tile";
};

export function PoseGuide({ kind, code = "472", variant = "header" }: Props) {
  const isHeader = variant === "header";
  const stroke = isHeader ? "#ffffff" : "currentColor";
  const accent = isHeader ? "#fde047" : "#2563eb";
  const softFill = isHeader ? "rgba(255,255,255,0.16)" : "rgba(37,99,235,0.14)";
  const svgClass = isHeader ? "h-full w-full" : "h-full w-full text-slate-600 dark:text-zinc-200";

  if (kind === "defect") {
    return (
      <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
        <rect x="14" y="18" width="28" height="32" rx="4" fill={softFill} stroke={stroke} strokeWidth="2" />
        <path d="M42 26h5a5 5 0 0 1 0 10h-5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        <path d="M29 18l-3 7 4 4-3 6" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="29" cy="26" r="10" stroke={accent} strokeWidth="1.8" strokeDasharray="3 2" />
      </svg>
    );
  }

  if (kind === "peace") {
    return (
      <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
        {/* Hộp sản phẩm */}
        <rect x="10" y="24" width="22" height="24" rx="3" fill={softFill} stroke={stroke} strokeWidth="2" />
        {/* Bàn tay giơ 2 ngón "Hi" */}
        <path
          d="M40 31V15a2.5 2.5 0 0 1 5 0v14m0-14l4-1a2.5 2.5 0 0 1 3 2.5V34c0 6.5-4.5 11-10.5 11-5 0-8.5-3.5-8.5-8.5V33a2.5 2.5 0 0 1 5 0"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M41 12l-2-4m8 4l2-4" stroke={accent} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === "thumbs_up") {
    return (
      <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
        <rect x="10" y="24" width="20" height="24" rx="3" fill={softFill} stroke={stroke} strokeWidth="2" />
        <path
          d="M36 30h4l2-11a3 3 0 0 1 5.5 1.5L46 28h6a3 3 0 0 1 3 3.5l-2 11a4 4 0 0 1-4 3.5H36V30z"
          fill={softFill}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M43 13l-2-4m6 4l2-4" stroke={accent} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === "point_defect") {
    return (
      <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
        <rect x="10" y="22" width="24" height="26" rx="3" fill={softFill} stroke={stroke} strokeWidth="2" />
        <circle cx="28" cy="28" r="4" stroke={accent} strokeWidth="2" />
        <path
          d="M35 28h14a2.5 2.5 0 0 1 0 5h-7v7a4 4 0 0 1-4 4h-3"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === "open_hand") {
    return (
      <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
        <rect x="10" y="24" width="18" height="24" rx="3" fill={softFill} stroke={stroke} strokeWidth="2" />
        <path
          d="M36 34V18a2 2 0 0 1 4 0v12m0-14a2 2 0 0 1 4 0v14m0-12a2 2 0 0 1 4 0v14m0-9a2 2 0 0 1 4 0v12c0 6-4 10-9.5 10S33 43 33 38v-6a2 2 0 0 1 3-1.8"
          stroke={stroke}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === "ok_sign") {
    return (
      <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
        <rect x="10" y="24" width="20" height="24" rx="3" fill={softFill} stroke={stroke} strokeWidth="2" />
        <circle cx="42" cy="31" r="6" stroke={accent} strokeWidth="2" />
        <path d="M44 25V14m4 12l3-9m-1 13l4-6" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        <path d="M36 33v7a6 6 0 0 0 12 0v-5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // code_angle
  return (
    <svg viewBox="0 0 64 64" className={svgClass} fill="none" aria-hidden>
      <rect x="10" y="16" width="22" height="24" rx="3" fill={softFill} stroke={stroke} strokeWidth="1.8" />
      <rect
        x="24"
        y="30"
        width="30"
        height="20"
        rx="2.5"
        fill={isHeader ? "#ffffff" : "#ffffff"}
        stroke={isHeader ? "#ffffff" : "#1a73e8"}
        strokeWidth="1.5"
      />
      <text
        x="39"
        y="44"
        textAnchor="middle"
        fill={isHeader ? "#1a73e8" : "#1b1b1a"}
        fontSize="11"
        fontWeight="700"
        fontFamily="monospace"
      >
        {code}
      </text>
      <path d="M46 14l5 5-5 5" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M38 19h13" stroke={accent} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
