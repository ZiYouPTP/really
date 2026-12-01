// Endpoint ca demo cho giám khảo (/thu-ngay) theo Thỏa thuận API v1.2 (không cần đăng nhập).

import { apiFetch } from "./client";
import { isMockApi, VERIFY_TIMEOUT_MS } from "./config";
import { mapApiClaimToSubmittedClaim, mapDemoCaseList } from "./mappers";
import { ApiError, type Claim, type DemoCase } from "./types";

const MOCK_DEMO_CASES: DemoCase[] = [
  {
    caseId: "demo-ao-rach",
    title: "Áo linen rách túi thật (Đáng tin)",
    description: "Chụp liên tiếp cận chỗ rách, cử chỉ giơ 2 ngón tay và tờ giấy ghi mã 472",
    orderId: "DH-240093",
    thumbnailUrl: "/demo/shirt-defect.jpg",
  },
  {
    caseId: "demo-thieu-ro",
    title: "Ảnh cử chỉ hơi mờ / thiếu nét",
    description: "Sản phẩm khớp đơn nhưng góc mã bị lóa nhẹ khiến AI yêu cầu thêm bằng chứng",
    orderId: "DH-240112",
    thumbnailUrl: "/demo/jeans-product.jpg",
  },
  {
    caseId: "demo-nghi-gia",
    title: "Ảnh không khớp thử thách (Nghi ảnh giả)",
    description: "Thiếu mã phiên và chi tiết bề mặt không khớp ảnh sản phẩm gốc của shop",
    orderId: "DH-240117",
    thumbnailUrl: "/demo/shirt-code.jpg",
  },
];

function buildMockDemoClaim(caseItem: DemoCase): Claim {
  const nowIso = new Date().toISOString();
  if (caseItem.caseId === "demo-thieu-ro") {
    return {
      claimId: `clm_demo_${Date.now().toString(36)}`,
      orderId: caseItem.orderId,
      status: "pending_review",
      source: "demo",
      buyerId: "usr_demo",
      buyerName: "Giám khảo (Demo)",
      description: caseItem.description,
      submittedAt: nowIso,
      sellerDecision: "pending",
      evidencePhotos: [
        { imageIndex: 0, url: "/demo/jeans-product.jpg", label: "Cận chỗ hỏng", capturedAt: nowIso },
        { imageIndex: 1, url: "/demo/shirt-peace.jpg", label: "Cử chỉ tay", capturedAt: nowIso },
        { imageIndex: 2, url: "/demo/shirt-code.jpg", label: "Mã + góc chụp", capturedAt: nowIso },
      ],
      result: {
        verdict: "NEED_MORE_EVIDENCE",
        score: 62,
        summary: "Mã số ở ảnh 3 hơi mờ do ánh sáng chói",
        explanation:
          "Sản phẩm khớp mẫu gốc nhưng vùng tờ giấy ghi mã hơi thiếu sáng, cần chụp bổ sung ở nơi đủ sáng.",
        recommended_action: "REQUEST_MORE_PHOTOS",
        suggested_reply:
          "Chào bạn, ảnh ghi mã hơi mờ, vui lòng chụp bổ sung 1 tấm ở nơi đủ ánh sáng nhé.",
        signals: [
          {
            id: "challenge",
            label: "Đúng thử thách",
            weight: 40,
            score: 58,
            status: "warn",
            detail: "Thấy cử chỉ tay nhưng mã 472 ở ảnh 3 chưa sắc nét",
          },
          {
            id: "product_match",
            label: "Khớp sản phẩm gốc",
            weight: 25,
            score: 84,
            status: "pass",
            detail: "Chất liệu và kiểu dáng khớp ảnh gốc",
          },
          {
            id: "angle_consistency",
            label: "Nhất quán giữa các góc",
            weight: 15,
            score: 60,
            status: "warn",
            detail: "Cần góc chụp rộng rõ toàn bộ sản phẩm",
          },
          {
            id: "damage_plausibility",
            label: "Vết hỏng hợp lý",
            weight: 10,
            score: 70,
            status: "warn",
            detail: "Vết lỗi có dấu hiệu thật nhưng độ nét trung bình",
          },
          {
            id: "forensics",
            label: "Pháp y ảnh",
            weight: 10,
            score: 76,
            status: "pass",
            detail: "Không phát hiện dấu vết chỉnh sửa",
          },
        ],
      },
    };
  }

  if (caseItem.caseId === "demo-nghi-gia") {
    return {
      claimId: `clm_demo_${Date.now().toString(36)}`,
      orderId: caseItem.orderId,
      status: "pending_review",
      source: "demo",
      buyerId: "usr_demo",
      buyerName: "Giám khảo (Demo)",
      description: caseItem.description,
      submittedAt: nowIso,
      sellerDecision: "pending",
      evidencePhotos: [
        { imageIndex: 0, url: "/demo/shirt-code.jpg", label: "Cận chỗ hỏng", capturedAt: nowIso },
        { imageIndex: 1, url: "/demo/shirt-defect.jpg", label: "Cử chỉ tay", capturedAt: nowIso },
        { imageIndex: 2, url: "/demo/jeans-product.jpg", label: "Mã + góc chụp", capturedAt: nowIso },
      ],
      result: {
        verdict: "SUSPECTED_FAKE",
        score: 24,
        summary: "Không khớp cử chỉ và sản phẩm không đồng nhất giữa các góc",
        explanation:
          "Tín hiệu thử thách không đạt do thiếu cử chỉ đúng yêu cầu và bề mặt sản phẩm khác mẫu gốc của shop.",
        recommended_action: "HUMAN_REVIEW",
        suggested_reply:
          "Hồ sơ có dấu hiệu chưa hợp lệ và đã được chuyển bộ phận kiểm tra thủ công.",
        signals: [
          {
            id: "challenge",
            label: "Đúng thử thách",
            weight: 40,
            score: 12,
            status: "fail",
            detail: "Không phát hiện đúng cử chỉ tay và mã phiên trong khung hình",
          },
          {
            id: "product_match",
            label: "Khớp sản phẩm gốc",
            weight: 25,
            score: 35,
            status: "fail",
            detail: "Đặc điểm sản phẩm khác với ảnh gốc khi shop đóng gói",
          },
          {
            id: "angle_consistency",
            label: "Nhất quán giữa các góc",
            weight: 15,
            score: 28,
            status: "fail",
            detail: "Góc chụp rời rạc, không cùng chủ thể",
          },
          {
            id: "damage_plausibility",
            label: "Vết hỏng hợp lý",
            weight: 10,
            score: 25,
            status: "fail",
            detail: "Ánh sáng và chi tiết hư hỏng thiếu tự nhiên",
          },
          {
            id: "forensics",
            label: "Pháp y ảnh",
            weight: 10,
            score: 24,
            status: "fail",
            detail: "Nghi ngờ ảnh lấy lại từ nguồn sẵn có",
          },
        ],
      },
    };
  }

  return {
    claimId: `clm_demo_${Date.now().toString(36)}`,
    orderId: caseItem.orderId,
    status: "pending_review",
    source: "demo",
    buyerId: "usr_demo",
    buyerName: "Giám khảo (Demo)",
    description: caseItem.description,
    submittedAt: nowIso,
    sellerDecision: "pending",
    evidencePhotos: [
      { imageIndex: 0, url: "/demo/shirt-defect.jpg", label: "Cận chỗ hỏng", capturedAt: nowIso },
      { imageIndex: 1, url: "/demo/shirt-peace.jpg", label: "Cử chỉ tay", capturedAt: nowIso },
      { imageIndex: 2, url: "/demo/shirt-code.jpg", label: "Mã + góc chụp", capturedAt: nowIso },
    ],
    result: {
      verdict: "TRUSTED",
      score: 91,
      summary: "Cả 3 ảnh CAPTCHA khớp thử thách và trùng khớp sản phẩm gốc",
      explanation:
        "Ảnh chụp rõ vết rách tại mép túi áo, thấy rõ cử chỉ 2 ngón tay và mảnh giấy viết mã 472 đặt cạnh sản phẩm.",
      recommended_action: "REFUND",
      suggested_reply:
        "Chào bạn, shop đã xác nhận lỗi thực tế qua 3 ảnh xác thực và đồng ý hoàn tiền.",
      signals: [
        {
          id: "challenge",
          label: "Đúng thử thách",
          weight: 40,
          score: 96,
          status: "pass",
          detail: "Thấy rõ mã 472 viết tay và cử chỉ 2 ngón tay cạnh áo",
          regions: [{ image_index: 2, x: 0.65, y: 0.48, w: 0.22, h: 0.26, note: "Mã 472 viết tay" }],
        },
        {
          id: "product_match",
          label: "Khớp sản phẩm gốc",
          weight: 25,
          score: 92,
          status: "pass",
          detail: "Chất liệu vải linen trắng ngà và dáng cổ áo khớp ảnh shop",
        },
        {
          id: "angle_consistency",
          label: "Nhất quán giữa các góc",
          weight: 15,
          score: 88,
          status: "pass",
          detail: "Ba ảnh giữ nguyên sản phẩm và cùng mặt bàn gỗ tự nhiên",
        },
        {
          id: "damage_plausibility",
          label: "Vết hỏng hợp lý",
          weight: 10,
          score: 85,
          status: "pass",
          detail: "Độ sờn chỉ và rách mép túi khớp ánh sáng môi trường",
        },
        {
          id: "forensics",
          label: "Pháp y ảnh",
          weight: 10,
          score: 84,
          status: "pass",
          detail: "Ảnh tự nhiên, không thấy dấu hiệu chỉnh sửa",
        },
      ],
    },
  };
}

export async function listDemoCases(signal?: AbortSignal): Promise<DemoCase[]> {
  if (isMockApi) {
    return MOCK_DEMO_CASES;
  }
  const raw = await apiFetch<unknown>("/demo-cases", {
    method: "GET",
    suppressUnauthorizedEvent: true,
    signal,
  });
  return mapDemoCaseList(raw);
}

export async function verifyDemoCase(
  caseId: string,
  signal?: AbortSignal,
): Promise<Claim> {
  if (isMockApi) {
    const found = MOCK_DEMO_CASES.find((c) => c.caseId === caseId);
    if (!found) {
      throw new ApiError("Không tìm thấy ca demo này", "not_found", 404);
    }
    await new Promise((r) => setTimeout(r, 900));
    return buildMockDemoClaim(found);
  }

  const raw = await apiFetch<unknown>(`/demo/${encodeURIComponent(caseId)}/verify`, {
    method: "POST",
    timeoutMs: VERIFY_TIMEOUT_MS,
    suppressUnauthorizedEvent: true,
    signal,
  });
  return mapApiClaimToSubmittedClaim(raw);
}
