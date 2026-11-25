"use client";

// Trạng thái của một khiếu nại đi qua 3 màn: tạo khiếu nại → chụp → kết quả.
// Ảnh chỉ nằm trong bộ nhớ trình duyệt; kết quả được giữ trong sessionStorage
// để tải lại trang kết quả không bị mất.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { MockScenario } from "./api/mock";
import type { CapturedPhoto, Challenge, ClaimResult } from "./api/types";

type ClaimState = {
  orderId?: string;
  description: string;
  challenge?: Challenge;
  photos: CapturedPhoto[];
  result?: ClaimResult;
  mockScenario: MockScenario;
};

type ClaimStore = ClaimState & {
  startClaim: (orderId: string, description: string, challenge: Challenge) => void;
  renewChallenge: (challenge: Challenge) => void;
  addPhoto: (photo: CapturedPhoto) => void;
  removePhoto: (index: number) => void;
  setResult: (result: ClaimResult) => void;
  setMockScenario: (scenario: MockScenario) => void;
  reset: () => void;
};

const STORAGE_KEY = "that-khong:last-result";

const initialState: ClaimState = {
  description: "",
  photos: [],
  mockScenario: "trusted",
};

const ClaimContext = createContext<ClaimStore | null>(null);

function revokeAll(photos: CapturedPhoto[]) {
  photos.forEach((photo) => URL.revokeObjectURL(photo.url));
}

// Kết quả gần nhất trong sessionStorage (không có ảnh), đọc qua useSyncExternalStore.
type SavedClaim = Pick<ClaimState, "orderId" | "description" | "result">;

let savedCache: { raw: string | null; value: SavedClaim | null } = { raw: null, value: null };

function readSaved(): SavedClaim | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
  } catch {
    // sessionStorage có thể bị chặn; trang vẫn chạy được không cần nó.
  }
  if (raw !== savedCache.raw) {
    let value: SavedClaim | null = null;
    try {
      value = raw ? (JSON.parse(raw) as SavedClaim) : null;
    } catch {
      value = null;
    }
    savedCache = { raw, value };
  }
  return savedCache.value;
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function clearSaved() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Bỏ qua.
  }
}

export function ClaimProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ClaimState>(initialState);
  const saved = useSyncExternalStore(subscribeStorage, readSaved, () => null);

  const startClaim = useCallback((orderId: string, description: string, challenge: Challenge) => {
    clearSaved();
    setState((prev) => {
      revokeAll(prev.photos);
      return { ...prev, orderId, description, challenge, photos: [], result: undefined };
    });
  }, []);

  const renewChallenge = useCallback((challenge: Challenge) => {
    setState((prev) => {
      revokeAll(prev.photos);
      return { ...prev, challenge, photos: [], result: undefined };
    });
  }, []);

  const addPhoto = useCallback((photo: CapturedPhoto) => {
    setState((prev) => ({ ...prev, photos: [...prev.photos, photo] }));
  }, []);

  const removePhoto = useCallback((index: number) => {
    setState((prev) => {
      const target = prev.photos[index];
      if (target) URL.revokeObjectURL(target.url);
      return { ...prev, photos: prev.photos.filter((_, i) => i !== index) };
    });
  }, []);

  const setResult = useCallback((result: ClaimResult) => {
    setState((prev) => {
      try {
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ orderId: prev.orderId, description: prev.description, result }),
        );
      } catch {
        // Bỏ qua nếu không lưu được.
      }
      return { ...prev, result };
    });
  }, []);

  const setMockScenario = useCallback((mockScenario: MockScenario) => {
    setState((prev) => ({ ...prev, mockScenario }));
  }, []);

  const reset = useCallback(() => {
    clearSaved();
    setState((prev) => {
      revokeAll(prev.photos);
      return { ...initialState, mockScenario: prev.mockScenario };
    });
  }, []);

  // Tải lại trang kết quả: chưa có khiếu nại nào trong bộ nhớ thì dùng kết quả đã lưu.
  const restored = !state.challenge && !state.result && saved ? saved : null;

  const value = useMemo<ClaimStore>(
    () => ({
      ...state,
      ...(restored ?? {}),
      startClaim,
      renewChallenge,
      addPhoto,
      removePhoto,
      setResult,
      setMockScenario,
      reset,
    }),
    [state, restored, startClaim, renewChallenge, addPhoto, removePhoto, setResult, setMockScenario, reset],
  );

  return <ClaimContext.Provider value={value}>{children}</ClaimContext.Provider>;
}

export function useClaim() {
  const store = useContext(ClaimContext);
  if (!store) throw new Error("useClaim phải nằm trong <ClaimProvider>");
  return store;
}
