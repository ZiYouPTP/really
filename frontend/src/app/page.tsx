import Link from "next/link";
import { ArrowRight, Camera, ImageIcon, LayoutList } from "lucide-react";
import { MockBadge } from "@/components/ui/mock-badge";
import { Viewfinder } from "@/components/ui/viewfinder";

const ENTRIES = [
  {
    href: "/khieu-nai",
    icon: Camera,
    title: "Khiếu nại hàng lỗi",
    body: "Chụp theo thử thách ngẫu nhiên để chứng minh hàng hỏng là thật",
    ready: true,
  },
  {
    href: "/kiem-tra-anh",
    icon: ImageIcon,
    title: "Kiểm tra ảnh sản phẩm",
    body: "Xem ảnh của shop có dấu hiệu tạo bằng AI trước khi trả tiền",
    ready: false,
  },
  {
    href: "/van-hanh",
    icon: LayoutList,
    title: "Bảng thẩm định cho đội vận hành",
    body: "Hàng đợi khiếu nại xếp theo rủi ro, kèm căn cứ cho từng quyết định",
    ready: false,
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-10 pt-8">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink-900">Thật Không?</span>
        <MockBadge />
      </div>

      <section className="relative mt-8 overflow-hidden rounded-2xl bg-ink-900 px-6 pb-7 pt-10 text-white">
        <Viewfinder inset={14} />
        <p className="text-sm text-white/60">
          Mã thử thách <span className="font-mono text-white/80">472</span>
        </p>
        <h2 className="mt-3 text-2xl font-semibold leading-snug">
          Ảnh không còn là bằng chứng. Chụp theo thử thách thì có
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-white/70">
          Ảnh tạo bằng AI không thể có mã số và cử chỉ vừa được yêu cầu cách đây vài giây
        </p>
      </section>

      <ul className="mt-6 flex flex-col gap-3">
        {ENTRIES.map(({ href, icon: Icon, title, body, ready }) => {
          const content = (
            <>
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-600">
                <Icon size={18} strokeWidth={1.5} />
              </span>
              <span className="flex-1">
                <span className="flex items-start justify-between gap-2 text-sm font-medium text-ink-900">
                  {title}
                  {ready ? null : (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-ink-100 px-2 py-0.5 text-xs font-normal text-ink-500">
                      Sắp có
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-ink-500">{body}</span>
              </span>
              {ready ? <ArrowRight size={18} strokeWidth={1.5} className="mt-2.5 text-ink-400" /> : null}
            </>
          );
          const card = "flex items-start gap-3 rounded-xl border border-ink-900/8 bg-white p-4";
          return (
            <li key={href}>
              {ready ? (
                <Link href={href} className={`${card} transition-colors hover:border-ink-900/20`}>
                  {content}
                </Link>
              ) : (
                <div className={`${card} opacity-70`} aria-disabled>
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
