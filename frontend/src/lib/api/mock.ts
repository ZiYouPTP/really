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
  "Giơ 2 ngón tay cạnh sản phẩm",
  "Chạm ngón trỏ vào chỗ hỏng",
  "Đặt bàn tay mở bên trái sản phẩm",
];

const ANGLES = [
  "Chụp từ trên xuống",
  "Chụp nghiêng từ bên phải",
  "Chụp ngang tầm sản phẩm",
];

const CHALLENGE_TTL_MS = 120_000;

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Thử thách đã phát được lưu trong sessionStorage để không mất khi hot-reload.
const ISSUED_KEY = "that-khong:mock-challenges";

function readIssued(): Record<string, Challenge> {
  try {
    return JSON.parse(sessionStorage.getItem(ISSUED_KEY) ?? "{}") as Record<string, Challenge>;
  } catch {
    return {};
  }
}

function rememberChallenge(challenge: Challenge) {
  try {
    const now = Date.now();
    const kept = Object.fromEntries(
      Object.entries(readIssued()).filter(([, c]) => Date.parse(c.expires_at) > now),
    );
    kept[challenge.challenge_id] = challenge;
    sessionStorage.setItem(ISSUED_KEY, JSON.stringify(kept));
  } catch {
    // Không lưu được thì verify sẽ báo hết hạn, người dùng lấy thử thách mới.
  }
}

export async function mockCreateChallenge(orderId: string): Promise<Challenge> {
  await wait(400);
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

function buildSignals(seeds: SignalSeed[]): Signal[] {
  return seeds.map((seed) => ({
    ...seed,
    label: LABELS[seed.id],
    weight: WEIGHTS[seed.id],
    status: statusOf(seed.score),
  }));
}

function totalScore(signals: Signal[]) {
  return Math.round(
    signals.reduce((sum, s) => sum + (s.weight * s.score) / 100, 0),
  );
}

function scenarioResult(scenario: MockScenario, challenge: Challenge): ClaimResult {
  const code = challenge.code;
  const gesture = challenge.gesture.toLowerCase();

  if (scenario === "trusted") {
    const signals = buildSignals([
      {
        id: "challenge",
        score: 96,
        detail: `Thấy rõ mã ${code} viết tay và đúng yêu cầu "${gesture}"`,
        regions: [{ image_index: 0, x: 0.08, y: 0.62, w: 0.3, h: 0.2, note: `Mã ${code} trên giấy` }],
      },
      { id: "product_match", score: 91, detail: "Màu men, dáng quai và logo đáy khớp ảnh gốc của shop" },
      {
        id: "angle_consistency",
        score: 88,
        detail: "Hai ảnh cho thấy cùng một vết mẻ ở miệng cốc",
        regions: [
          { image_index: 0, x: 0.46, y: 0.18, w: 0.18, h: 0.14, note: "Vết mẻ" },
          { image_index: 1, x: 0.4, y: 0.22, w: 0.2, h: 0.16, note: "Cùng vết mẻ, góc khác" },
        ],
      },
      { id: "damage_plausibility", score: 82, detail: "Cạnh vết mẻ sắc, bóng đổ khớp hướng sáng của ảnh" },
      { id: "forensics", score: 80, detail: "Không thấy dấu vết chỉnh sửa; không có nhãn C2PA của công cụ tạo ảnh" },
    ]);
    return {
      verdict: "TRUSTED",
      score: totalScore(signals),
      summary: "Ảnh đáp ứng đúng thử thách và khớp sản phẩm gốc",
      explanation:
        "Cả hai ảnh được chụp trong app trước khi thử thách hết hạn. Mã và cử chỉ yêu cầu xuất hiện rõ, vết hỏng nhất quán giữa hai góc chụp. Có thể hoàn tiền ngay.",
      recommended_action: "REFUND",
      suggested_reply:
        "Chào bạn, shop đã xem ảnh và xác nhận cốc bị mẻ khi giao. Shop hoàn đủ tiền đơn hàng trong hôm nay. Xin lỗi bạn vì sự cố này.",
      signals,
    };
  }

  if (scenario === "need_more") {
    const signals = buildSignals([
      {
        id: "challenge",
        score: 55,
        detail: `Thấy mã nhưng số cuối bị ngón tay che, chưa đọc chắc được "${code}"`,
        regions: [{ image_index: 0, x: 0.1, y: 0.6, w: 0.32, h: 0.2, note: "Số cuối của mã bị che" }],
      },
      { id: "product_match", score: 85, detail: "Màu men và dáng cốc khớp ảnh gốc" },
      {
        id: "angle_consistency",
        score: 50,
        detail: "Chỉ ảnh thứ nhất thấy chỗ hỏng; ảnh thứ hai bị lóa",
        regions: [{ image_index: 1, x: 0.3, y: 0.15, w: 0.4, h: 0.3, note: "Vùng bị lóa sáng" }],
      },
      { id: "damage_plausibility", score: 70, detail: "Vết hỏng có thể là thật nhưng ảnh chưa đủ nét" },
      { id: "forensics", score: 75, detail: "Không thấy dấu vết chỉnh sửa rõ ràng" },
    ]);
    return {
      verdict: "NEED_MORE_EVIDENCE",
      score: totalScore(signals),
      summary: "Mã thử thách bị che và một ảnh bị lóa",
      explanation:
        "Ảnh có vẻ thật nhưng chưa đọc rõ mã thử thách và ảnh thứ hai không thấy chỗ hỏng. Nên yêu cầu người mua chụp lại với thử thách mới.",
      recommended_action: "REQUEST_MORE_PHOTOS",
      suggested_reply:
        "Chào bạn, shop cần thêm một ảnh rõ hơn để xử lý nhanh. Bạn bấm \"Chụp lại\" trong đơn, làm theo thử thách mới và chụp sao cho thấy rõ mã và chỗ hỏng nhé.",
      signals,
    };
  }

  const signals = buildSignals([
    {
      id: "challenge",
      score: 8,
      detail: `Không thấy mã ${code} và không thấy cử chỉ yêu cầu trong cả hai ảnh`,
    },
    {
      id: "product_match",
      score: 45,
      detail: "Hoa văn trên thân cốc khác ảnh gốc của shop",
      regions: [{ image_index: 0, x: 0.3, y: 0.35, w: 0.36, h: 0.3, note: "Hoa văn khác ảnh gốc" }],
    },
    {
      id: "angle_consistency",
      score: 30,
      detail: "Vết nứt ở hai ảnh nằm ở hai vị trí khác nhau",
      regions: [
        { image_index: 0, x: 0.42, y: 0.2, w: 0.22, h: 0.36, note: "Vết nứt ở bên phải" },
        { image_index: 1, x: 0.22, y: 0.24, w: 0.22, h: 0.34, note: "Vết nứt chuyển sang bên trái" },
      ],
    },
    {
      id: "damage_plausibility",
      score: 20,
      detail: "Vết nứt hình mạng nhện nhưng không có mảnh vỡ; vệt sáng trên vết nứt ngược hướng nguồn sáng",
    },
    { id: "forensics", score: 25, detail: "Bộ dò ảnh AI báo xác suất cao (chỉ là tín hiệu phụ)" },
  ]);
  return {
    verdict: "SUSPECTED_FAKE",
    score: totalScore(signals),
    summary: "Không đáp ứng thử thách, vết nứt không nhất quán giữa hai ảnh",
    explanation:
      "Ảnh không chứa mã và cử chỉ của thử thách, vết nứt thay đổi vị trí giữa hai ảnh và ánh sáng trên vết nứt không hợp lý. Không nên hoàn tiền tự động; chuyển người xem xét.",
    recommended_action: "HUMAN_REVIEW",
    suggested_reply:
      "Chào bạn, shop chưa xác minh được tình trạng sản phẩm qua ảnh đã gửi. Bạn vui lòng quay một video ngắn theo hướng dẫn trong đơn để shop kiểm tra lại nhé.",
    signals,
  };
}

export async function mockVerifyClaim(
  input: VerifyClaimInput,
  scenario: MockScenario,
): Promise<ClaimResult> {
  const challenge = readIssued()[input.challengeId];
  if (!challenge || Date.parse(challenge.expires_at) < Date.now()) {
    throw new ApiError("challenge_expired", "Thử thách không còn hiệu lực. Hãy lấy thử thách mới.");
  }
  await wait(2200);
  return scenarioResult(scenario, challenge);
}
