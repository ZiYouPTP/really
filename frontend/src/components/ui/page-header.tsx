import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

type MaxWidth = "md" | "lg" | "2xl";

type Props = {
  title: string;
  backHref?: string;
  backLabel?: string;
  right?: ReactNode;
  maxWidth?: MaxWidth;
};

const WIDTH_CLASS: Record<MaxWidth, string> = {
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
};

export function PageHeader({
  title,
  backHref,
  backLabel = "Quay lại",
  right,
  maxWidth = "md",
}: Props) {
  return (
    <header className="sticky top-0 z-20 border-b border-ink-900/8 bg-white/95 backdrop-blur transition-colors dark:border-white/10 dark:bg-zinc-950/90">
      <div className={`mx-auto flex h-14 w-full ${WIDTH_CLASS[maxWidth]} items-center gap-2 px-4`}>
        {backHref ? (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="-ml-2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-700 hover:bg-ink-900/5 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </Link>
        ) : null}
        <h1 className="flex-1 truncate text-base font-medium text-ink-900 dark:text-zinc-50">
          {title}
        </h1>
        {right}
      </div>
    </header>
  );
}
