// Ảnh minh họa vẽ bằng canvas cho chế độ giả lập khi máy không có camera.
// Chỉ dùng để phát triển giao diện; bản demo cho giám khảo cần ảnh chụp thật.

export async function createDemoPhoto(code: string, index: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 960;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Mặt bàn
  ctx.fillStyle = index === 0 ? "#cbbfae" : "#c4b8a6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Cốc
  const cx = index === 0 ? 700 : 620;
  ctx.fillStyle = "#3f7f8c";
  ctx.beginPath();
  ctx.roundRect(cx - 170, 220, 340, 400, [12, 12, 60, 60]);
  ctx.fill();
  ctx.lineWidth = 34;
  ctx.strokeStyle = "#3f7f8c";
  ctx.beginPath();
  ctx.arc(cx + 200, 400, 80, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.fillStyle = "#2f6470";
  ctx.fillRect(cx - 170, 220, 340, 24);

  // Vết mẻ ở miệng cốc
  ctx.fillStyle = "#cbbfae";
  ctx.beginPath();
  ctx.moveTo(cx + 20, 218);
  ctx.lineTo(cx + 90, 218);
  ctx.lineTo(cx + 60, 272);
  ctx.closePath();
  ctx.fill();

  // Tờ giấy ghi mã
  if (index === 0) {
    ctx.save();
    ctx.translate(250, 700);
    ctx.rotate(-0.06);
    ctx.fillStyle = "#fbfaf6";
    ctx.fillRect(-150, -90, 300, 180);
    ctx.fillStyle = "#1d2a5c";
    ctx.font = "600 110px 'Segoe Print', 'Comic Sans MS', cursive";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(code, 0, 8);
    ctx.restore();
  }

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.font = "500 28px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Ảnh demo ${index + 1}`, 32, 56);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9));
}
