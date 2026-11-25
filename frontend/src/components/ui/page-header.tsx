import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

type Props = {
  title: string;
  backHref?: string;
  backLabel?: string;
  right?: ReactNode;
};

export function PageHeader({ title, backHref, backLabel = "Quay lại", right }: Props) {
  return (
    <header className="sticky top-0 z-10 border-b border-ink-900/8 bg-ink-50/90 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-md items-center gap-2 px-4">
        {backHref ? (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="-ml-2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-700 hover:bg-ink-900/5"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </Link>
        ) : null}
        <h1 className="flex-1 truncate text-base font-medium text-ink-900">{title}</h1>
        {right}
      </div>
    </header>
  );
}
