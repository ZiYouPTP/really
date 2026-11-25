// Kiểu dữ liệu theo thỏa thuận API trong docs/api-contract.md.

export type Challenge = {
  challenge_id: string;
  code: string;
  gesture: string;
  angle: string;
  expires_at: string;
};

export type Verdict = "TRUSTED" | "NEED_MORE_EVIDENCE" | "SUSPECTED_FAKE";

export type RecommendedAction = "REFUND" | "REQUEST_MORE_PHOTOS" | "HUMAN_REVIEW";

export type SignalId =
  | "challenge"
  | "product_match"
  | "angle_consistency"
  | "damage_plausibility"
  | "forensics";

export type SignalStatus = "pass" | "warn" | "fail";

export type Region = {
  image_index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
};

export type Signal = {
  id: SignalId;
  label: string;
  weight: number;
  score: number;
  status: SignalStatus;
  detail: string;
  regions?: Region[];
};

export type ClaimResult = {
  verdict: Verdict;
  score: number;
  summary: string;
  explanation: string;
  recommended_action: RecommendedAction;
  suggested_reply: string;
  signals: Signal[];
};

export type CapturedPhoto = {
  blob: Blob;
  url: string;
  capturedAt: string;
  source: "camera" | "demo";
};

export type VerifyClaimInput = {
  challengeId: string;
  orderId: string;
  description: string;
  photos: CapturedPhoto[];
};

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
