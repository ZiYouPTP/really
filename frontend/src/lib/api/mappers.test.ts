import assert from "node:assert/strict";
import test from "node:test";
import { joinApiUrl, parseApiError } from "./client";
import {
  mapApiClaimToSubmittedClaim,
  mapApiOrderToOrder,
  mapApiResultToClaimResult,
  mapDemoCaseList,
  mapOrderListToPaginated,
  mapVerifyResponse,
} from "./mappers";

test("mapApiOrderToOrder maps v1.2 snake_case Order payload accurately", () => {
  const mapped = mapApiOrderToOrder({
    id: "DH-240117",
    product: "Cốc sứ men lam 350 ml",
    description: "Cốc sứ tráng men, có quai",
    variant: "Màu lam ngọc",
    quantity: 1,
    price: 129000,
    shipping_fee: 0,
    total_price: 129000,
    shop: "Gốm Lam Thủy",
    shop_badge: null,
    seller_id: "usr_seller_1",
    buyer_id: "usr_buyer_1",
    buyer_name: "Người mua demo",
    status: "delivered",
    category: "cup",
    image_url: "https://cdn.example.com/product-images/DH-240117/1.jpg",
    image_urls: [
      "https://cdn.example.com/product-images/DH-240117/1.jpg",
      "https://cdn.example.com/product-images/DH-240117/2.jpg",
    ],
    ordered_at: "2026-11-20T03:00:00.000Z",
    delivered_at: "2026-11-23T03:00:00.000Z",
    return_deadline: "2026-12-07T03:00:00.000Z",
    return_issues: ["Vỡ, mẻ", "Nứt men"],
    can_refund: true,
  });

  assert.equal(mapped.id, "DH-240117");
  assert.equal(mapped.totalPrice, 129000);
  assert.equal(mapped.imageUrl, "https://cdn.example.com/product-images/DH-240117/1.jpg");
  assert.equal(mapped.imageUrls?.length, 2);
  assert.equal(mapped.orderedOn, "20/11/2026");
  assert.equal(mapped.deliveredOn, "23/11/2026");
  assert.equal(mapped.returnDeadline, "07/12/2026");
  assert.equal(mapped.recipient, undefined);
  assert.equal(mapped.paymentMethod, undefined);
});

test("mapOrderListToPaginated handles paginated backend wrapper", () => {
  const page = mapOrderListToPaginated({
    items: [
      {
        id: "DH-1",
        product: "Ly gốm",
        price: 100000,
        status: "shipping",
        category: "cup",
      },
    ],
    total: 10,
    page: 1,
    page_size: 1,
  });

  assert.equal(page.items.length, 1);
  assert.equal(page.total, 10);
  assert.equal(page.hasMore, true);
});

test("mapApiResultToClaimResult preserves not_applicable signal for DH-FREE", () => {
  const result = mapApiResultToClaimResult({
    verdict: "TRUSTED",
    score: 86,
    summary: "Đủ bằng chứng thật",
    explanation: "Cả 3 ảnh đều rõ nét",
    recommended_action: "REFUND",
    suggested_reply: "Shop duyệt hoàn tiền",
    signals: [
      {
        id: "challenge",
        label: "Đúng thử thách",
        weight: 53,
        score: 90,
        status: "pass",
        detail: "Rõ mã 472",
      },
      {
        id: "product_match",
        label: "Khớp sản phẩm gốc",
        weight: 0,
        score: 0,
        status: "not_applicable",
        detail: "Đơn tự do không có ảnh gốc",
      },
    ],
  });

  assert.equal(result.verdict, "TRUSTED");
  assert.equal(result.signals[1]?.status, "not_applicable");
  assert.equal(result.signals[1]?.weight, 0);
  assert.equal(result.signals[1]?.score, 0);
});

test("mapApiClaimToSubmittedClaim maps v1.2 flat Claim + ordered evidence", () => {
  const claim = mapApiClaimToSubmittedClaim({
    claim_id: "clm_7f3a9c2e",
    order_id: "DH-240117",
    buyer_id: "usr_buyer_1",
    buyer_name: "Người mua demo",
    description: "Miệng cốc bị mẻ",
    status: "pending_review",
    source: "live",
    submitted_at: "2026-11-27T07:05:12.000Z",
    verdict: "TRUSTED",
    score: 91,
    summary: "Đạt",
    explanation: "Ảnh thật",
    recommended_action: "REFUND",
    suggested_reply: "OK",
    signals: [],
    evidence: [
      { image_index: 2, url: "https://cdn.example.com/3.jpg", captured_at: "2026-11-27T07:03:20Z" },
      { image_index: 0, url: "https://cdn.example.com/1.jpg", captured_at: "2026-11-27T07:03:10Z" },
    ],
    seller_decision: "pending",
  });

  assert.equal(claim.claimId, "clm_7f3a9c2e");
  assert.equal(claim.source, "live");
  assert.equal(claim.evidencePhotos[0]?.imageIndex, 0);
  assert.equal(claim.evidencePhotos[0]?.url, "https://cdn.example.com/1.jpg");
  assert.equal(claim.evidencePhotos[1]?.imageIndex, 2);
});

test("mapDemoCaseList maps /demo-cases payload", () => {
  const cases = mapDemoCaseList([
    {
      case_id: "demo-coc-that",
      title: "Cốc mẻ thật",
      description: "Người mua chụp đúng thử thách 472 trên điện thoại",
      order_id: "DH-240117",
      thumbnail_url: "https://cdn.example.com/demo.jpg",
    },
  ]);
  assert.equal(cases.length, 1);
  assert.equal(cases[0]?.caseId, "demo-coc-that");
  assert.equal(cases[0]?.orderId, "DH-240117");
});

test("mapVerifyResponse handles v1.2 flat Claim response", () => {
  const outcome = mapVerifyResponse(
    {
      claim_id: "clm_v12_1",
      order_id: "DH-240117",
      status: "pending_review",
      verdict: "NEED_MORE_EVIDENCE",
      score: 62,
      summary: "Hơi mờ",
      explanation: "Cần chụp lại",
      recommended_action: "REQUEST_MORE_PHOTOS",
      suggested_reply: "Vui lòng chụp lại",
      signals: [],
    },
    200,
  );
  assert.equal(outcome.kind, "completed");
  if (outcome.kind === "completed") {
    assert.equal(outcome.claimId, "clm_v12_1");
    assert.equal(outcome.result.verdict, "NEED_MORE_EVIDENCE");
  }
});

test("joinApiUrl prevents double slashes and preserves /api/v1 base path", () => {
  assert.equal(joinApiUrl("https://fn.lambda-url.aws/api/v1/", "/orders"), "https://fn.lambda-url.aws/api/v1/orders");
  assert.equal(joinApiUrl("http://localhost:8000/api/v1", "challenge"), "http://localhost:8000/api/v1/challenge");
});

test("parseApiError parses nested v1.2 error payload and Retry-After header", async () => {
  const expiredRes = new Response(
    JSON.stringify({
      error: {
        code: "challenge_expired",
        message: "Thử thách đã hết hạn. Hãy nhận thử thách mới",
        details: { resource: "challenge" },
        request_id: "req_3f9a1c2b7d",
      },
    }),
    {
      status: 410,
      headers: { "Content-Type": "application/json", "X-Request-ID": "req_3f9a1c2b7d" },
    },
  );
  const expiredErr = await parseApiError(expiredRes);
  assert.equal(expiredErr.code, "challenge_expired");
  assert.equal(expiredErr.status, 410);
  assert.equal(expiredErr.requestId, "req_3f9a1c2b7d");
  assert.equal(expiredErr.details?.resource, "challenge");

  const rateLimitedRes = new Response(
    JSON.stringify({
      error: {
        code: "rate_limited",
        message: "Bạn thao tác quá nhanh",
        details: null,
        request_id: "req_rate_1",
      },
    }),
    {
      status: 429,
      headers: { "Content-Type": "application/json", "Retry-After": "45" },
    },
  );
  const rateErr = await parseApiError(rateLimitedRes);
  assert.equal(rateErr.code, "rate_limited");
  assert.equal(rateErr.retryAfterSeconds, 45);
});
