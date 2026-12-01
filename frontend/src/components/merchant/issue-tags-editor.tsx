"use client";

import { useState } from "react";
import { Check, Plus, RotateCcw, X } from "lucide-react";
import {
  DEFAULT_ISSUES_BY_CATEGORY,
  SUGGESTED_RETURN_ISSUES,
  type OrderCategory,
} from "@/lib/orders";

export function IssueTagsEditor({
  value,
  category,
  onChange,
  compact = false,
}: {
  value: string[];
  category: OrderCategory;
  onChange: (next: string[]) => void;
  compact?: boolean;
}) {
  const [customTag, setCustomTag] = useState("");

  const allChoices = Array.from(
    new Set([
      ...DEFAULT_ISSUES_BY_CATEGORY[category],
      ...SUGGESTED_RETURN_ISSUES,
      ...value,
    ]),
  );

  function toggleTag(tag: string) {
    if (value.includes(tag)) {
      if (value.length <= 1) return; // Giữ tối thiểu 1 tình trạng lỗi để người mua chọn.
      onChange(value.filter((item) => item !== tag));
    } else {
      onChange([...value, tag]);
    }
  }

  function handleAddCustom() {
    const trimmed = customTag.trim();
    if (!trimmed) return;
    if (!value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setCustomTag("");
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-800 dark:text-zinc-200">
          Các tình trạng lỗi cho phép khách chọn khi hoàn hàng ({value.length})
        </span>
        <button
          type="button"
          onClick={() => onChange([...DEFAULT_ISSUES_BY_CATEGORY[category]])}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-500 hover:text-ink-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <RotateCcw size={11} />
          Mặc định theo loại
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {allChoices.map((tag) => {
          const active = value.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-ink-950 bg-ink-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                  : "border-ink-900/12 bg-white text-ink-600 hover:border-ink-900/25 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-white/30"
              }`}
            >
              {active ? <Check size={11} strokeWidth={2.5} /> : null}
              <span>{tag}</span>
              {active && value.length > 1 ? (
                <X size={11} className="ml-0.5 opacity-70" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className={`flex items-center gap-2 ${compact ? "max-w-sm" : "max-w-md"}`}>
        <input
          type="text"
          value={customTag}
          onChange={(e) => setCustomTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder="Thêm lý do lỗi riêng (ví dụ: Bung đế, Hở keo)…"
          className="h-8 min-w-0 flex-1 rounded-lg border border-ink-900/12 bg-white px-2.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
        />
        <button
          type="button"
          onClick={handleAddCustom}
          disabled={!customTag.trim()}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-ink-900/12 bg-ink-50 px-2.5 text-xs font-medium text-ink-800 hover:bg-ink-100 disabled:opacity-40 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
        >
          <Plus size={13} />
          Thêm
        </button>
      </div>
    </div>
  );
}
