// Sinh 3 thử thách nhỏ ngẫu nhiên theo phong cách CAPTCHA cho mỗi phiên chụp.
// Đảm bảo tương thích hoàn toàn với Challenge từ backend (code, gesture, angle).

import type { CaptchaGuideKind, CaptchaStep, Challenge } from "@/lib/api/types";

const DEFECT_VARIANTS = [
  {
    title: "Chụp hàng hóa bị lỗi",
    shortLabel: "Chỗ bị lỗi",
    instruction: "Đưa vị trí hư hỏng vào giữa khung hình, rõ nét và đủ sáng",
  },
  {
    title: "Cận cảnh vị trí hư hỏng",
    shortLabel: "Cận chỗ lỗi",
    instruction: "Chụp gần chỗ sản phẩm bị lỗi để thấy rõ tình trạng thực tế",
  },
];

function inferGuideFromGesture(gesture: string): {
  title: string;
  shortLabel: string;
  guideKind: CaptchaGuideKind;
} {
  const g = gesture.toLowerCase();
  if (g.includes("2 ngón") || g.includes("hi")) {
    return { title: 'Giơ tay "Hi" với 2 ngón', shortLabel: 'Giơ tay "Hi"', guideKind: "peace" };
  }
  if (g.includes("ngón cái") || g.includes("like")) {
    return { title: 'Giơ ngón cái "OK"', shortLabel: "Giơ ngón cái", guideKind: "thumbs_up" };
  }
  if (g.includes("ngón trỏ") || g.includes("chỉ")) {
    return { title: "Chỉ ngón trỏ vào chỗ lỗi", shortLabel: "Chỉ chỗ lỗi", guideKind: "point_defect" };
  }
  if (g.includes("5 ngón") || g.includes("bàn tay mở")) {
    return { title: "Xòe bàn tay 5 ngón", shortLabel: "Xòe 5 ngón", guideKind: "open_hand" };
  }
  if (g.includes("ok")) {
    return { title: "Làm dấu tay OK", shortLabel: "Dấu tay OK", guideKind: "ok_sign" };
  }
  return { title: gesture, shortLabel: "Cử chỉ tay", guideKind: "peace" };
}

function shortAngleLabel(angle: string): string {
  const a = angle.toLowerCase();
  if (a.includes("trên xuống")) return "Từ trên xuống";
  if (a.includes("nghiêng")) return "Góc nghiêng 45°";
  return "Góc toàn cảnh";
}

export function buildCaptchaSteps(challenge: Challenge): CaptchaStep[] {
  const seed = challenge.code.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const defect = DEFECT_VARIANTS[seed % DEFECT_VARIANTS.length];
  const gestureMeta = inferGuideFromGesture(challenge.gesture);

  return [
    {
      id: `${challenge.challenge_id}-step-1`,
      slotIndex: 0,
      title: defect.title,
      shortLabel: defect.shortLabel,
      instruction: defect.instruction,
      guideKind: "defect",
    },
    {
      id: `${challenge.challenge_id}-step-2`,
      slotIndex: 1,
      title: gestureMeta.title,
      shortLabel: gestureMeta.shortLabel,
      instruction: `${challenge.gesture} ngay trong cùng khung hình`,
      guideKind: gestureMeta.guideKind,
    },
    {
      id: `${challenge.challenge_id}-step-3`,
      slotIndex: 2,
      title: `${shortAngleLabel(challenge.angle)} + mã ${challenge.code}`,
      shortLabel: `Mã ${challenge.code}`,
      instruction: `Viết mã ${challenge.code} ra giấy đặt cạnh hàng, ${challenge.angle.toLowerCase()}`,
      guideKind: "code_angle",
      code: challenge.code,
    },
  ];
}
