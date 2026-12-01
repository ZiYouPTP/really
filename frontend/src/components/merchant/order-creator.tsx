"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Sparkles, Trash2 } from "lucide-react";
import { InlineErrorNotice } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { formatApiErrorDisplay, isMockApi } from "@/lib/api/client";
import { useClaim } from "@/lib/claim-store";
import { blobToCompactDataUrl } from "@/lib/image-utils";
import {
  DEFAULT_ISSUES_BY_CATEGORY,
  ORDER_STATUS_LABEL,
  type Order,
  type OrderCategory,
  type OrderStatus,
} from "@/lib/orders";
import { IssueTagsEditor } from "./issue-tags-editor";

const CATEGORIES: { id: OrderCategory; label: string }[] = [
  { id: "cup", label: "Đồ gia dụng / Gốm sứ" },
  { id: "pants", label: "Quần / Thời trang" },
  { id: "shirt", label: "Áo / May mặc" },
  { id: "headphones", label: "Tai nghe / Điện tử" },
  { id: "powerbank", label: "Phụ kiện công nghệ" },
  { id: "flower", label: "Hoa / Quà tặng" },
];

const ADMIN_PRESETS = [
  {
    label: "Mẫu Ly sứ (Đã giao)",
    product: "Ly giữ nhiệt inox 500ml phủ sơn tĩnh điện",
    variant: "Xanh rêu nhám",
    description: "Ly giữ nhiệt 2 lớp inox 304 kèm nắp chống tràn và ống hút thép không gỉ.",
    price: 185_000,
    category: "cup" as OrderCategory,
    status: "delivered" as OrderStatus,
  },
  {
    label: "Mẫu Áo khoác (Đang giao)",
    product: "Áo khoác kaki dù 2 lớp chống gió",
    variant: "Be sáng, Size L",
    description: "Áo khoác form boxy vải kaki nhẹ trượt nước, lót lưới thoáng khí.",
    price: 349_000,
    category: "shirt" as OrderCategory,
    status: "shipping" as OrderStatus,
  },
  {
    label: "Mẫu Tai nghe (Đã hủy)",
    product: "Tai nghe Bluetooth True Wireless Pro",
    variant: "Trắng sứ",
    description: "Hộp sạc hỗ trợ sạc nhanh Type-C, micro lọc ồn đàm thoại rõ nét.",
    price: 520_000,
    category: "headphones" as OrderCategory,
    status: "cancelled" as OrderStatus,
  },
];

type SelectedImageItem = {
  id: string;
  file: File;
  previewUrl: string;
  dataUrl?: string;
};

export function OrderCreator({
  mode,
  onCreated,
}: {
  mode: "seller" | "admin";
  onCreated?: (order: Order) => void;
}) {
  const { currentUser, accounts, createOrder } = useClaim();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const buyers = accounts.filter((acc) => acc.role === "buyer");
  const sellers = accounts.filter((acc) => acc.role === "seller");

  const [product, setProduct] = useState("");
  const [variant, setVariant] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("249000");
  const [quantity, setQuantity] = useState("1");
  const [shippingFee, setShippingFee] = useState("0");
  const [category, setCategory] = useState<OrderCategory>("cup");
  const [returnIssues, setReturnIssues] = useState<string[]>(DEFAULT_ISSUES_BY_CATEGORY.cup);
  const [status, setStatus] = useState<OrderStatus>("delivered");
  const [buyerId, setBuyerId] = useState("*");
  const [shopName, setShopName] = useState(
    mode === "seller" ? currentUser?.shopName || "Gốm Lam Thủy" : sellers[0]?.shopName || "Gốm Lam Thủy",
  );
  const [selectedImages, setSelectedImages] = useState<SelectedImageItem[]>([]);
  const [processingImages, setProcessingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<{ message: string; requestId?: string } | null>(
    null,
  );
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  const previewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const statusOptions: OrderStatus[] =
    mode === "admin"
      ? ["pending", "shipping", "delivered", "return_review", "refunded", "cancelled"]
      : ["pending", "shipping", "delivered"];

  function removeSelectedImage(id: string) {
    setSelectedImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target && previewUrlsRef.current.has(target.previewUrl)) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function clearSelectedImages() {
    for (const url of previewUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    previewUrlsRef.current.clear();
    setSelectedImages([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 3 - selectedImages.length);
    if (remainingSlots === 0) {
      setActionError({ message: "Mỗi đơn tối đa 3 ảnh sản phẩm gốc" });
      return;
    }

    const picked = files.slice(0, remainingSlots);
    setActionError(null);
    setProcessingImages(true);

    try {
      const additions: SelectedImageItem[] = [];
      for (const file of picked) {
        if (!file.type.startsWith("image/")) continue;
        const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        if (isMockApi) {
          const dataUrl = await blobToCompactDataUrl(file, 480, 0.78);
          if (dataUrl) {
            additions.push({ id, file, previewUrl: dataUrl, dataUrl });
          }
        } else {
          const objectUrl = URL.createObjectURL(file);
          previewUrlsRef.current.add(objectUrl);
          additions.push({ id, file, previewUrl: objectUrl });
        }
      }
      if (additions.length > 0) {
        setSelectedImages((prev) => [...prev, ...additions].slice(0, 3));
      }
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không xử lý được tệp ảnh vừa chọn");
      setActionError({ message: info.message, requestId: info.requestId });
    } finally {
      setProcessingImages(false);
    }
  }

  function applyPreset(preset: (typeof ADMIN_PRESETS)[number]) {
    setProduct(preset.product);
    setVariant(preset.variant);
    setDescription(preset.description);
    setPrice(String(preset.price));
    setCategory(preset.category);
    setReturnIssues(DEFAULT_ISSUES_BY_CATEGORY[preset.category]);
    setStatus(preset.status);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!product.trim() || processingImages || submitting) return;
    if (!isMockApi && selectedImages.length === 0) {
      setActionError({ message: "Cần chọn ít nhất 1 ảnh sản phẩm gốc (tối đa 3 ảnh)" });
      return;
    }
    setActionError(null);
    setSubmitting(true);

    try {
      const selectedBuyer = buyers.find((b) => b.id === buyerId);
      const created = await createOrder({
        product,
        description,
        variant,
        quantity: Number(quantity) || 1,
        price: Math.max(1000, Number(price) || 100_000),
        shippingFee: Math.max(0, Number(shippingFee) || 0),
        status: isMockApi ? status : "delivered",
        category,
        returnIssues,
        shop: shopName,
        sellerId: currentUser?.id || "acc_seller_1",
        buyerId,
        buyerName: selectedBuyer?.name || "Nguyễn Minh Quân",
        imageDataUrl: isMockApi ? selectedImages[0]?.dataUrl || undefined : undefined,
        productImages: !isMockApi ? selectedImages.map((item) => item.file) : undefined,
      });

      setLastCreatedId(created.id);
      setProduct("");
      setVariant("");
      setDescription("");
      clearSelectedImages();
      onCreated?.(created);
    } catch (err) {
      const info = formatApiErrorDisplay(err, "Không thể tạo đơn hàng lúc này");
      setActionError({ message: info.message, requestId: info.requestId });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-ink-900/8 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-900/6 pb-3 dark:border-white/10">
        <div>
          <h2 className="text-base font-semibold text-ink-950 dark:text-zinc-50">
            {mode === "admin" ? "Tạo đơn hàng giả lập (Ánh xạ sang Người mua & Người bán)" : "Tạo đơn hàng mới"}
          </h2>
          <p className="mt-0.5 text-xs text-ink-500 dark:text-zinc-400">
            Đơn tạo ra sẽ tự động đồng bộ trực tiếp sang trang Quản lý đơn hàng của Người mua
          </p>
        </div>

        {mode === "admin" ? (
          <div className="flex flex-wrap gap-1.5">
            {ADMIN_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="inline-flex items-center gap-1 rounded-lg border border-ink-900/10 bg-ink-50 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-100 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <Sparkles size={12} />
                {preset.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-12">
        {/* Cột tải ảnh sản phẩm */}
        <div className="lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-medium text-ink-700 dark:text-zinc-300">
              Hình ảnh sản phẩm {!isMockApi ? "(bắt buộc 1–3 ảnh)" : "(1–3 ảnh)"}
            </span>
            <span className="font-mono text-[11px] text-ink-400 dark:text-zinc-500">
              {selectedImages.length}/3
            </span>
          </div>
          <div className="mt-1.5 flex flex-col gap-2.5">
            {selectedImages.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {selectedImages.map((img, index) => (
                  <div
                    key={img.id}
                    className="relative aspect-square overflow-hidden rounded-xl border border-ink-900/10 bg-ink-100 dark:border-white/15 dark:bg-zinc-800"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- preview ảnh upload */}
                    <img
                      src={img.previewUrl}
                      alt={`Ảnh sản phẩm ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeSelectedImage(img.id)}
                      aria-label={`Xóa ảnh ${index + 1}`}
                      className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-bad"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {selectedImages.length < 3 ? (
              <label className="flex min-h-[140px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink-300 bg-ink-50 p-4 text-center transition-colors hover:border-captcha hover:bg-captcha-soft/30 dark:border-white/20 dark:bg-zinc-800/80 dark:hover:border-blue-400 dark:hover:bg-blue-950/30">
                <ImagePlus size={22} strokeWidth={1.6} className="text-ink-500 dark:text-zinc-400" />
                <span className="text-xs font-medium text-ink-700 dark:text-zinc-200">
                  {processingImages
                    ? "Đang xử lý ảnh…"
                    : selectedImages.length === 0
                      ? "Tải 1–3 ảnh sản phẩm gốc"
                      : `Thêm ảnh (${selectedImages.length}/3)`}
                </span>
                <span className="text-[11px] text-ink-500 dark:text-zinc-400">
                  JPG, PNG (tự nén tối đa 1600 px · 600 KB/ảnh)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/*"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : null}
          </div>
        </div>

        {/* Cột thông tin chi tiết đơn hàng */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:col-span-8">
          <div className="sm:col-span-2">
            <label
              htmlFor="ord-product"
              className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
            >
              Tên sản phẩm
            </label>
            <input
              id="ord-product"
              type="text"
              required
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              placeholder="Ví dụ: Áo thun cotton 250gsm form boxy"
              className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
            />
          </div>

          <div>
            <label
              htmlFor="ord-variant"
              className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
            >
              Phân loại hàng
            </label>
            <input
              id="ord-variant"
              type="text"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              placeholder="Ví dụ: Xám tro, Size M"
              className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
            />
          </div>

          <div>
            <label
              htmlFor="ord-cat"
              className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
            >
              Nhóm hàng (biểu tượng mặc định)
            </label>
            <select
              id="ord-cat"
              value={category}
              onChange={(e) => {
                const nextCat = e.target.value as OrderCategory;
                setCategory(nextCat);
                setReturnIssues(DEFAULT_ISSUES_BY_CATEGORY[nextCat]);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="ord-desc"
              className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
            >
              Mô tả sản phẩm
            </label>
            <textarea
              id="ord-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả chất liệu, quy cách đóng gói và đặc điểm nhận dạng sản phẩm…"
              className="mt-1 w-full resize-none rounded-xl border border-ink-900/12 bg-white p-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-400"
            />
          </div>

          <div>
            <label
              htmlFor="ord-price"
              className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
            >
              Đơn giá (VNĐ)
            </label>
            <input
              id="ord-price"
              type="number"
              min={1000}
              step={1000}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 font-mono text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="ord-qty"
                className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
              >
                Số lượng
              </label>
              <input
                id="ord-qty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 font-mono text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
              />
            </div>
            <div>
              <label
                htmlFor="ord-ship"
                className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
              >
                Phí ship
              </label>
              <input
                id="ord-ship"
                type="number"
                min={0}
                step={1000}
                value={shippingFee}
                onChange={(e) => setShippingFee(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 font-mono text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
              />
            </div>
          </div>

          {isMockApi ? (
            <>
              <div>
                <label
                  htmlFor="ord-buyer"
                  className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                >
                  Liên kết tới Người mua
                </label>
                <select
                  id="ord-buyer"
                  value={buyerId}
                  onChange={(e) => setBuyerId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
                >
                  <option value="*">Tất cả tài khoản Người mua (Demo)</option>
                  {buyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ord-status"
                  className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                >
                  Trạng thái đơn ban đầu
                </label>
                <select
                  id="ord-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                  className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
                >
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_LABEL[st]}
                    </option>
                  ))}
                </select>
              </div>

              {mode === "admin" ? (
                <div className="sm:col-span-2">
                  <label
                    htmlFor="ord-shop"
                    className="block text-xs font-medium text-ink-700 dark:text-zinc-300"
                  >
                    Tên cửa hàng hiển thị
                  </label>
                  <input
                    id="ord-shop"
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-ink-900/12 bg-white px-3 text-sm text-ink-900 focus:border-captcha focus:outline-none dark:border-white/15 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400"
                  />
                </div>
              ) : null}
            </>
          ) : (
            <div className="rounded-xl border border-ink-900/8 bg-ink-50/70 px-3.5 py-2.5 text-xs text-ink-600 sm:col-span-2 dark:border-white/10 dark:bg-zinc-800/60 dark:text-zinc-300">
              Theo API v1.2, đơn tạo mới tự động đặt trạng thái{" "}
              <span className="font-medium text-ink-900 dark:text-zinc-100">
                Đã hoàn tất đơn hàng
              </span>{" "}
              và gán cho Người mua demo để thử nghiệm khiếu nại ngay.
            </div>
          )}

          <div className="rounded-xl border border-ink-900/8 bg-ink-50/70 p-3.5 sm:col-span-2 dark:border-white/10 dark:bg-zinc-800/60">
            <IssueTagsEditor
              value={returnIssues}
              category={category}
              onChange={setReturnIssues}
            />
          </div>
        </div>
      </div>

      {actionError ? (
        <div className="mt-4">
          <InlineErrorNotice message={actionError.message} requestId={actionError.requestId} />
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-900/6 pt-4 dark:border-white/10">
        {lastCreatedId ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-good dark:text-emerald-400">
            <Check size={15} strokeWidth={2} />
            Đã tạo đơn <span className="font-mono">{lastCreatedId}</span> và đồng bộ sang trang
            Người mua
          </p>
        ) : (
          <span className="text-xs text-ink-500 dark:text-zinc-400">
            Đơn trạng thái &ldquo;Đã hoàn tất đơn hàng&rdquo; sẽ mở ngay nút Yêu cầu hoàn tiền
          </span>
        )}
        <Button type="submit" size="lg" disabled={processingImages || submitting}>
          {processingImages
            ? "Đang xử lý ảnh…"
            : submitting
              ? "Đang tạo đơn…"
              : mode === "admin"
                ? "Phát hành đơn giả lập"
                : "Tạo đơn hàng"}
        </Button>
      </div>
    </form>
  );
}
