// Ảnh demo quần áo thực tế cho chế độ giả lập khi máy chưa gắn camera.

import type { CaptchaStep } from "@/lib/api/types";

const DEMO_ASSET_PATHS = [
  "/demo/shirt-defect.jpg",
  "/demo/shirt-peace.jpg",
  "/demo/shirt-code.jpg",
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Cannot load ${src}`));
    img.src = src;
  });
}

export async function createDemoPhoto(
  code: string,
  index: number,
  step?: CaptchaStep,
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 960;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const assetPath = DEMO_ASSET_PATHS[index % DEMO_ASSET_PATHS.length];
  try {
    const photo = await loadImage(assetPath);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  } catch {
    // Dự phòng nếu chưa tải được ảnh tĩnh.
    ctx.fillStyle = "#e6e3dc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Nếu bước 3 (ảnh tờ giấy ghi mã) dùng mã ngẫu nhiên khác 472, vẽ lại tờ giấy ghi đúng mã phiên hiện tại.
  if (index === 2 && code !== "472") {
    ctx.save();
    ctx.translate(716, 610);
    ctx.rotate(0.28);
    ctx.fillStyle = "#f4f2ec";
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 18;
    ctx.fillRect(-130, -145, 260, 290);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#1d3a8a";
    ctx.font = "700 104px 'Segoe Print', 'Comic Sans MS', cursive";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(code, 0, 0);
    ctx.restore();
  }

  // Nhãn góc tinh gọn đánh dấu bước CAPTCHA
  ctx.fillStyle = "rgba(16, 16, 15, 0.72)";
  ctx.beginPath();
  ctx.roundRect(24, 24, 340, 44, 22);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "500 21px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Demo · ${step?.shortLabel ?? `Ảnh ${index + 1}`}`, 44, 46);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9));
}
