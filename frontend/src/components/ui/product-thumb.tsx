import { Coffee, Flower2, Shirt } from "lucide-react";
import type { OrderCategory } from "@/lib/orders";

const ICONS = { cup: Coffee, shirt: Shirt, flower: Flower2 } as const;

export function ProductThumb({ category, size = 48 }: { category: OrderCategory; size?: number }) {
  const Icon = ICONS[category];
  return (
    <span
      style={{ width: size, height: size }}
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-500"
    >
      <Icon size={Math.round(size * 0.42)} strokeWidth={1.5} />
    </span>
  );
}
