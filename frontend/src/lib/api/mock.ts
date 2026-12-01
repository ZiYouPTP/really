// API giả lập để frontend chạy độc lập khi chưa có backend.
// Không phân tích ảnh thật: kết quả lấy theo kịch bản chọn trong bảng "Giả lập".

import type {
  Challenge,
  ClaimResult,
  Signal,
  SignalId,
  VerifyClaimInput,
} from "./types";
import { ApiError } from "./types";

export type MockScenario = "trusted" | "need_more" | "suspected";

export const MOCK_SCENARIOS: { id: MockScenario; label: string }[] = [
  { id: "trusted", label: "Ảnh thật" },
  { id: "need_more", label: "Thiếu căn cứ" },
  { id: "suspected", label: "Ảnh AI" },
];

const GESTURES = [
  "Giơ tay \"Hi\" 2 ngón cạnh sản phẩm",
  "Giơ ngón tay cái \"OK\" cạnh sản phẩm",
  "Chỉ ngón trỏ vào chỗ bị lỗi",
  "Đặt bàn tay mở 5 ngón bên cạnh sản phẩm",
  "Làm dấu tay OK 3 ngón cạnh sản phẩm",
];

const ANGLES = [
  "Chụp từ trên xuống",
  "Chụp nghiêng 45 độ từ bên phải",
  "Chụp góc rộng thấy toàn bộ sản phẩm",
];

const CHALLENGE_TTL_MS = 120_000;

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Thử thách đã phát được lưu trong sessionStorage (kèm bộ nhớ dự phòng cho WebView).
const ISSUED_KEY = "that-khong:mock-challenges";
let issuedMemoryFallback: Record<string, Challenge> = {};

function readIssued(): Record<string, Challenge> {
  try {
    const raw = sessionStorage.getItem(ISSUED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Challenge>) : issuedMemoryFallback;
  } catch {
    return issuedMemoryFallback;
  }
}

function rememberChallenge(challenge: Challenge) {
  const now = Date.now();
  const kept = Object.fromEntries(
    Object.entries(readIssued()).filter(([, c]) => Date.parse(c.expires_at) > now),
  );
  kept[challenge.challenge_id] = challenge;
  issuedMemoryFallback = kept;
  try {
    sessionStorage.setItem(ISSUED_KEY, JSON.stringify(kept));
  } catch {
    // Đã lưu trong issuedMemoryFallback.
  }
}

export async function mockCreateChallenge(orderId: string): Promise<Challenge> {
  await wait(320);
  const challenge: Challenge = {
    challenge_id: `ch_${orderId.slice(-4)}${Math.random().toString(36).slice(2, 6)}`,
    code: String(Math.floor(100 + Math.random() * 900)),
    gesture: pick(GESTURES),
    angle: pick(ANGLES),
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
  };
  rememberChallenge(challenge);
  return challenge;
}

const WEIGHTS: Record<SignalId, number> = {
  challenge: 40,
  product_match: 25,
  angle_consistency: 15,
  damage_plausibility: 10,
  forensics: 10,
};

const LABELS: Record<SignalId, string> = {
  challenge: "Đúng thử thách",
  product_match: "Khớp sản phẩm gốc",
  angle_consistency: "Nhất quán giữa các góc",
  damage_plausibility: "Vết hỏng hợp lý",
  forensics: "Pháp y ảnh",
};

type SignalSeed = Omit<Signal, "label" | "weight" | "status">;

const statusOf = (score: number): Signal["status"] =>
  score >= 75 ? "pass" : score >= 40 ? "warn" : "fail";

function buildSignals(seeds: SignalSeed[], freeObjectMode = false): Signal[] {
  return seeds.map((seed) => {
    if (freeObjectMode && seed.id === "product_match") {
      return {
        ...seed,
        label: LABELS[seed.id],
        weight: 0,
        score: 0,
        status: "not_applicable",
        detail:
          "Đơn tự do DH-FREE cho phép kiểm tra với đồ vật bất kỳ nên không đối chiếu sản phẩm gốc",
      };
    }
    const scaledWeight = freeObjectMode
      ? Math.round((WEIGHTS[seed.id] * 1000) / 75) / 10
      : WEIGHTS[seed.id];
    return {
      ...seed,
      label: LABELS[seed.id],
      weight: scaledWeight,
      status: statusOf(seed.score),
    };
  });
}

function totalScore(signals: Signal[]) {
  const activeWeight = signals.reduce(
    (sum, s) => sum + (s.status === "not_applicable" ? 0 : s.weight),
    0,
  );
  if (activeWeight <= 0) return 0;
  const weighted = signals.reduce(
    (sum, s) => sum + (s.status === "not_applicable" ? 0 : s.weight * s.score),
    0,
  );
  return Math.round(weighted / activeWeight);
}

function scenarioResult(
  scenario: MockScenario,
  challenge: Challenge,
  freeObjectMode = false,
): ClaimResult {
  const code = challenge.code;
  const gesture = challenge.gesture.toLowerCase();

  if (scenario === "trusted") {
    const signals = buildSignals(
      [
        {
          id: "challenge",
          score: 96,
          detail: `Thấy rõ vết lỗi ở ảnh 1, đúng cử chỉ "${gesture}" ở ảnh 2 và mã ${code} ở ảnh 3`,
          regions: [
            { image_index: 1, x: 0.14, y: 0.2, w: 0.28, h: 0.34, note: `Cử chỉ "${gesture}"` },
            { image_index: 2, x: 0.08, y: 0.62, w: 0.3, h: 0.2, note: `Mã ${code} trên giấy` },
          ],
        },
        { id: "product_match", score: 92, detail: "Màu sắc, chất liệu và chi tiết sản phẩm khớp ảnh gốc của shop" },
        {
          id: "angle_consistency",
          score: 88,
          detail: "Cả 3 góc chụp đều nhất quán cùng một vị trí hư hỏng",
          regions: [
            { image_index: 0, x: 0.44, y: 0.22, w: 0.22, h: 0.18, note: "Vị trí lỗi cận cảnh" },
            { image_index: 2, x: 0.4, y: 0.24, w: 0.2, h: 0.16, note: "Cùng vết lỗi ở góc khác" },
          ],
        },
        { id: "damage_plausibility", score: 84, detail: "Chi tiết vết lỗi rõ nét, bóng đổ tự nhiên khớp hướng sáng" },
        { id: "forensics", score: 82, detail: "Chụp liên tiếp trong phiên; không có dấu hiệu chỉnh sửa hay tạo bằng AI" },
      ],
      freeObjectMode,
    );
    return {
      verdict: "TRUSTED",
      score: totalScore(signals),
      summary: "Cả 3 ảnh CAPTCHA khớp thử thách và trùng khớp sản phẩm gốc",
      explanation:
        "Chuỗi 3 ảnh được chụp trực tiếp trong thời gian quy định. Cử chỉ ngẫu nhiên, mã số phiên và chi tiết sản phẩm đều nhất quán giữa các góc. Đủ cơ sở hoàn tiền tự động.",
      recommended_action: "REFUND",
      suggested_reply:
        "Chào bạn, shop đã nhận đủ 3 ảnh xác thực và xác nhận lỗi sản phẩm đúng thực tế. Yêu cầu hoàn tiền của bạn đã được duyệt.",
      signals,
    };
  }

  if (scenario === "need_more") {
    const signals = buildSignals(
      [
        {
          id: "challenge",
          score: 56,
          detail: `Cử chỉ ở ảnh 2 chưa rõ và số cuối của mã "${code}" ở ảnh 3 hơi mờ`,
          regions: [{ image_index: 2, x: 0.1, y: 0.6, w: 0.32, h: 0.2, note: "Mã xác thực hơi mờ" }],
        },
        { id: "product_match", score: 85, detail: "Kiểu dáng và màu sắc khớp sản phẩm đã giao" },
        {
          id: "angle_consistency",
          score: 52,
          detail: "Ảnh 1 thấy rõ lỗi nhưng ảnh 3 bị lóa sáng ở góc sản phẩm",
          regions: [{ image_index: 2, x: 0.3, y: 0.15, w: 0.4, h: 0.3, note: "Vùng bị lóa sáng" }],
        },
        { id: "damage_plausibility", score: 70, detail: "Vết hỏng có dấu hiệu thật nhưng cần thêm độ nét" },
        { id: "forensics", score: 76, detail: "Không thấy dấu vết cắt ghép rõ ràng" },
      ],
      freeObjectMode,
    );
    return {
      verdict: "NEED_MORE_EVIDENCE",
      score: totalScore(signals),
      summary: "Ảnh chụp bị lóa sáng và chưa đọc chắc được mã thử thách",
      explanation:
        "Sản phẩm khớp với đơn hàng nhưng ảnh cử chỉ và mã số chưa đủ rõ để hệ thống duyệt tự động. Người mua nên lấy thử thách mới và chụp ở nơi đủ sáng.",
      recommended_action: "REQUEST_MORE_PHOTOS",
      suggested_reply:
        "Chào bạn, ảnh xác thực vừa gửi hơi mờ ở phần mã và góc nghiêng. Bạn vui lòng bấm chụp lại theo thử thách mới ở nơi đủ ánh sáng nhé.",
      signals,
    };
  }

  const signals = buildSignals(
    [
      {
        id: "challenge",
        score: 10,
        detail: `Không khớp cử chỉ "${gesture}" và không thấy mã ${code} trong ảnh đã gửi`,
      },
      {
        id: "product_match",
        score: 44,
        detail: "Chi tiết bề mặt và họa tiết trên sản phẩm khác ảnh gốc của shop",
        regions: [{ image_index: 0, x: 0.3, y: 0.35, w: 0.36, h: 0.3, note: "Chi tiết khác ảnh gốc" }],
      },
      {
        id: "angle_consistency",
        score: 28,
        detail: "Vị trí vết hỏng thay đổi bất thường giữa ảnh 1 và ảnh 3",
        regions: [
          { image_index: 0, x: 0.42, y: 0.2, w: 0.22, h: 0.36, note: "Vết lỗi ở bên phải" },
          { image_index: 2, x: 0.22, y: 0.24, w: 0.22, h: 0.34, note: "Vết lỗi dịch sang bên trái" },
        ],
      },
      {
        id: "damage_plausibility",
        score: 22,
        detail: "Vết hỏng có cạnh mịn bất thường, ánh sáng phản chiếu ngược hướng môi trường",
      },
      { id: "forensics", score: 20, detail: "Phát hiện dấu hiệu ảnh đã qua chỉnh sửa hoặc lấy từ nguồn có sẵn" },
    ],
    freeObjectMode,
  );
  return {
    verdict: "SUSPECTED_FAKE",
    score: totalScore(signals),
    summary: "Không đáp ứng thử thách CAPTCHA, vị trí lỗi mâu thuẫn giữa các ảnh",
    explanation:
      "Các ảnh không thể hiện đúng cử chỉ và mã phiên được cấp, đồng thời vết hỏng không nhất quán giữa các góc chụp. Hệ thống chặn duyệt tự động và chuyển đội vận hành kiểm tra.",
    recommended_action: "HUMAN_REVIEW",
    suggested_reply:
      "Chào bạn, hệ thống chưa xác minh được tính xác thực qua bộ ảnh vừa gửi. Yêu cầu của bạn đang được chuyển sang bộ phận kiểm tra thủ công.",
    signals,
  };
}

export async function mockVerifyClaim(
  input: VerifyClaimInput,
  scenario: MockScenario,
): Promise<ClaimResult> {
  const challenge = readIssued()[input.challengeId];
  if (!challenge || Date.parse(challenge.expires_at) < Date.now()) {
    throw new ApiError("Thử thách đã hết hạn. Hãy lấy thử thách mới.", "challenge_expired", 410);
  }
  await wait(1900);
  return scenarioResult(scenario, challenge, input.orderId === "DH-FREE");
}
