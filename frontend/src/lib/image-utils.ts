// Tiện ích xử lý & nén ảnh phía client trước khi upload (v1.2: cạnh dài <= 1600px, dung lượng <= 600KB).

export async function compressImageForUpload(
  blob: Blob,
  options: { maxDimension?: number; maxBytes?: number; initialQuality?: number } = {},
): Promise<Blob> {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof Image === "undefined"
  ) {
    return blob;
  }

  const maxDimension = options.maxDimension ?? 1600;
  const maxBytes = options.maxBytes ?? 600 * 1024;
  const startQuality = options.initialQuality ?? 0.85;

  // Ảnh đã nhẹ và đúng định dạng JPEG/PNG vẫn chuẩn hóa kích thước tối đa để giữ đúng chuẩn API.
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không đọc được tệp ảnh"));
      el.src = objectUrl;
    });

    const longestSide = Math.max(img.width || 1, img.height || 1);
    if (longestSide <= maxDimension && blob.size <= maxBytes && (blob.type === "image/jpeg" || blob.type === "image/png")) {
      return blob;
    }

    const scale = Math.min(1, maxDimension / longestSide);
    const width = Math.max(1, Math.round((img.width || maxDimension) * scale));
    const height = Math.max(1, Math.round((img.height || maxDimension) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return blob;
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [startQuality, 0.72, 0.58, 0.45];
    let bestBlob: Blob | null = null;
    for (const q of qualities) {
      const encoded = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((res) => resolve(res), "image/jpeg", q),
      );
      if (!encoded) continue;
      bestBlob = encoded;
      if (encoded.size <= maxBytes) {
        return encoded;
      }
    }
    return bestBlob ?? blob;
  } catch {
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function blobToCompactDataUrl(
  blob: Blob,
  maxDimension = 480,
  quality = 0.76,
): Promise<string> {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof Image === "undefined"
  ) {
    return "";
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không đọc được ảnh"));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || maxDimension) * scale));
    const height = Math.max(1, Math.round((img.height || maxDimension) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return "";
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
