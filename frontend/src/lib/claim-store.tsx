"use client";

// Kho trạng thái hợp nhất cho toàn bộ hệ thống REALLY!:
// - UI/session capture state: thử thách hiện tại, slots ảnh camera (chỉ trong bộ nhớ), bước chụp, kết quả hiện tại
// - Server state (khi isMockApi === false): lấy từ auth-api, orders-api, claims-api, KHÔNG dùng localStorage làm database
// - Demo-only state (khi isMockApi === true): ủy thác cho mock-store.ts

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { buildCaptchaSteps } from "@/components/capture/captcha-challenges";
import { login as apiLogin, logout as apiLogout, register as apiRegister, getMe } from "./api/auth-api";
import { listClaims, submitDecision } from "./api/claims-api";
import { isMockApi } from "./api/config";
import type { MockScenario } from "./api/mock";
import {
  MOCK_PUBLIC_ACCOUNTS,
  SEED_MOCK_CLAIMS,
  mockClearLastResult,
  mockLoginAsDemo,
  mockRecordVerifiedClaim,
  mockResetDemoData,
  readMockClaims,
  readMockLastResult,
  readMockOrders,
  readMockPublicAccounts,
  readMockSession,
  subscribeMockStore,
} from "./api/mock-store";
import {
  createOrder as apiCreateOrder,
  deleteOrderApi,
  getOrder as apiGetOrder,
  listOrders as apiListOrders,
  updateOrder as apiUpdateOrder,
} from "./api/orders-api";
import { subscribeUnauthorized } from "./api/session";
import {
  ApiError,
  type CaptchaStep,
  type CapturedPhoto,
  type Challenge,
  type Claim,
  type ClaimListParams,
  type ClaimResult,
  type CreateOrderInput,
  type DecisionResponse,
  type OrderListParams,
  type RegisterInput,
  type SellerDecision,
  type User,
  type UserRole,
} from "./api/types";
import { getClaimStatus } from "./api/verification-api";
import { ROLE_HOME } from "./auth";
import { SEED_ORDERS, type Order, type OrderStatus } from "./orders";

export const CAPTCHA_SLOT_COUNT = 3;

export type PhotoSlots = [
  CapturedPhoto | null,
  CapturedPhoto | null,
  CapturedPhoto | null,
];

export type { ClaimEvidenceSnapshot, CreateOrderInput, SellerDecision, Claim as SubmittedClaimRecord } from "./api/types";

type CaptureFlowState = {
  orderId?: string;
  description: string;
  challenge?: Challenge;
  steps: CaptchaStep[];
  slots: PhotoSlots;
  activeClaimId?: string;
  result?: ClaimResult;
  mockScenario: MockScenario;
};

type AuthActionResult =
  | { ok: true; user: User; redirectTo: string }
  | { ok: false; message: string; requestId?: string; status?: number };

type ClaimStore = Omit<CaptureFlowState, "slots"> & {
  slots: PhotoSlots;
  photos: CapturedPhoto[];
  isHydrated: boolean;
  authChecked: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  currentUser: User | null;
  accounts: User[];
  orders: Order[];
  ordersLoading: boolean;
  ordersError: ApiError | null;
  claims: Claim[];
  claimsLoading: boolean;
  claimsError: ApiError | null;
  refreshOrders: (params?: OrderListParams) => Promise<void>;
  refreshClaims: (params?: ClaimListParams) => Promise<void>;
  fetchOrderById: (orderId: string, signal?: AbortSignal) => Promise<Order>;
  fetchClaimById: (claimId: string, signal?: AbortSignal) => Promise<Claim>;
  login: (email: string, password: string) => Promise<AuthActionResult>;
  loginAsDemo: (role: UserRole) => Promise<AuthActionResult>;
  registerAccount: (input: RegisterInput) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  createOrder: (input: CreateOrderInput) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<Order>;
  updateOrderReturnIssues: (orderId: string, returnIssues: string[]) => Promise<Order>;
  deleteOrder: (orderId: string) => Promise<void>;
  decideClaim: (
    claimId: string,
    decision: Exclude<SellerDecision, "pending">,
    note?: string,
  ) => Promise<DecisionResponse>;
  resetDemoData: () => void;
  startClaim: (orderId: string, description: string, challenge: Challenge) => void;
  renewChallenge: (challenge: Challenge) => void;
  setPhotoAt: (index: number, photo: CapturedPhoto) => void;
  addPhoto: (photo: CapturedPhoto) => void;
  removePhoto: (index: number) => void;
  setResult: (
    result: ClaimResult,
    options?: { claimId?: string; claim?: Claim },
  ) => Promise<string | undefined>;
  setMockScenario: (scenario: MockScenario) => void;
  reset: () => void;
};

const emptySlots = (): PhotoSlots => [null, null, null];

const initialCaptureState: CaptureFlowState = {
  description: "",
  steps: [],
  slots: emptySlots(),
  mockScenario: "trusted",
};

const EMPTY_USERS: User[] = [];
const EMPTY_ORDERS: Order[] = [];
const EMPTY_CLAIMS: Claim[] = [];

const ClaimContext = createContext<ClaimStore | null>(null);

function revokeSlots(slots: PhotoSlots) {
  slots.forEach((photo) => {
    if (photo) URL.revokeObjectURL(photo.url);
  });
}

const subscribeNoop = () => () => {};
const getHydratedClient = () => true;
const getHydratedServer = () => false;

function upsertOrder(list: Order[], target: Order): Order[] {
  const exists = list.some((item) => item.id === target.id);
  if (!exists) return [target, ...list];
  return list.map((item) => (item.id === target.id ? target : item));
}

function upsertClaim(list: Claim[], target: Claim): Claim[] {
  const exists = list.some((item) => item.claimId === target.claimId);
  const updated = exists
    ? list.map((item) => (item.claimId === target.claimId ? target : item))
    : [target, ...list];
  return [...updated].sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
}

export function getLatestClaimForOrder(claims: Claim[], orderId: string | undefined): Claim | undefined {
  if (!orderId) return undefined;
  return claims.find((c) => c.orderId === orderId);
}

export function ClaimProvider({ children }: { children: ReactNode }) {
  const [captureState, setCaptureState] = useState<CaptureFlowState>(initialCaptureState);
  const slotsRef = useRef<PhotoSlots>(captureState.slots);

  useEffect(() => {
    slotsRef.current = captureState.slots;
  }, [captureState.slots]);

  // Cleanup toàn bộ object URL còn lại khi provider bị unmount.
  useEffect(() => {
    return () => {
      revokeSlots(slotsRef.current);
    };
  }, []);

  const isHydrated = useSyncExternalStore(subscribeNoop, getHydratedClient, getHydratedServer);

  // Mock-only subscriptions (khi API URL có giá trị thì dùng reader rỗng, không chạm localStorage).
  const mockAccounts = useSyncExternalStore(
    isMockApi ? subscribeMockStore : subscribeNoop,
    isMockApi ? readMockPublicAccounts : () => EMPTY_USERS,
    () => (isMockApi ? MOCK_PUBLIC_ACCOUNTS : EMPTY_USERS),
  );
  const mockUser = useSyncExternalStore(
    isMockApi ? subscribeMockStore : subscribeNoop,
    isMockApi ? readMockSession : () => null,
    () => null,
  );
  const mockOrders = useSyncExternalStore(
    isMockApi ? subscribeMockStore : subscribeNoop,
    isMockApi ? readMockOrders : () => EMPTY_ORDERS,
    () => (isMockApi ? SEED_ORDERS : EMPTY_ORDERS),
  );
  const mockClaims = useSyncExternalStore(
    isMockApi ? subscribeMockStore : subscribeNoop,
    isMockApi ? readMockClaims : () => EMPTY_CLAIMS,
    () => (isMockApi ? SEED_MOCK_CLAIMS : EMPTY_CLAIMS),
  );
  const mockLastResult = useSyncExternalStore(
    isMockApi ? subscribeMockStore : subscribeNoop,
    isMockApi ? readMockLastResult : () => null,
    () => null,
  );

  // Server state (chỉ dùng khi isMockApi === false).
  const [serverAuthChecked, setServerAuthChecked] = useState(isMockApi);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [serverUser, setServerUser] = useState<User | null>(null);
  const [serverOrders, setServerOrders] = useState<Order[]>([]);
  const [serverOrdersLoading, setServerOrdersLoading] = useState(false);
  const [serverOrdersError, setServerOrdersError] = useState<ApiError | null>(null);
  const [serverClaims, setServerClaims] = useState<Claim[]>([]);
  const [serverClaimsLoading, setServerClaimsLoading] = useState(false);
  const [serverClaimsError, setServerClaimsError] = useState<ApiError | null>(null);

  const ordersAbortRef = useRef<AbortController | null>(null);
  const claimsAbortRef = useRef<AbortController | null>(null);

  const refreshOrders = useCallback(async (params?: OrderListParams) => {
    if (isMockApi) return;
    ordersAbortRef.current?.abort();
    const controller = new AbortController();
    ordersAbortRef.current = controller;

    setServerOrdersLoading(true);
    setServerOrdersError(null);
    try {
      const page = await apiListOrders(params, controller.signal);
      if (!controller.signal.aborted) {
        setServerOrders(page.items);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "request_aborted") return;
      if (!controller.signal.aborted) {
        setServerOrdersError(
          err instanceof ApiError
            ? err
            : new ApiError("Không tải được danh sách đơn hàng", "network_error"),
        );
      }
    } finally {
      if (ordersAbortRef.current === controller) {
        setServerOrdersLoading(false);
      }
    }
  }, []);

  const refreshClaims = useCallback(async (params?: ClaimListParams) => {
    if (isMockApi) return;
    claimsAbortRef.current?.abort();
    const controller = new AbortController();
    claimsAbortRef.current = controller;

    setServerClaimsLoading(true);
    setServerClaimsError(null);
    try {
      // Mặc định chỉ lấy khiếu nại thật: khiếu nại của trang thử ngay (demo) và script đánh giá (eval)
      // nằm cùng đơn với người bán demo nên sẽ lấn hết hộp thư nếu không lọc.
      const page = await listClaims(params ?? { source: "live", pageSize: 50 }, controller.signal);
      if (!controller.signal.aborted) {
        setServerClaims(page.items);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "request_aborted") return;
      if (!controller.signal.aborted) {
        setServerClaimsError(
          err instanceof ApiError
            ? err
            : new ApiError("Không tải được danh sách khiếu nại", "network_error"),
        );
      }
    } finally {
      if (claimsAbortRef.current === controller) {
        setServerClaimsLoading(false);
      }
    }
  }, []);

  // Lắng nghe sự kiện 401 tập trung từ API client.
  useEffect(() => {
    if (isMockApi) return;
    return subscribeUnauthorized((reason) => {
      ordersAbortRef.current?.abort();
      claimsAbortRef.current?.abort();
      setServerUser(null);
      setServerOrders([]);
      setServerClaims([]);
      setServerOrdersLoading(false);
      setServerClaimsLoading(false);
      setAuthNotice(reason || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại");
    });
  }, []);

  // Khôi phục phiên thật qua GET /auth/me khi khởi chạy ở API mode.
  useEffect(() => {
    if (isMockApi) return;
    let cancelled = false;

    getMe()
      .then((user) => {
        if (cancelled) return;
        setServerUser(user);
        setServerAuthChecked(true);
        if (user) {
          void refreshOrders();
          void refreshClaims();
        }
      })
      .catch(() => {
        if (cancelled) return;
        setServerUser(null);
        setServerAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshOrders, refreshClaims]);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  const fetchOrderById = useCallback(async (orderId: string, signal?: AbortSignal): Promise<Order> => {
    const order = await apiGetOrder(orderId, signal);
    if (!isMockApi) {
      setServerOrders((prev) => upsertOrder(prev, order));
    }
    return order;
  }, []);

  const fetchClaimById = useCallback(async (claimId: string, signal?: AbortSignal): Promise<Claim> => {
    const claim = await getClaimStatus(claimId, signal);
    if (!isMockApi) {
      setServerClaims((prev) => upsertClaim(prev, claim));
    }
    return claim;
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      setAuthNotice(null);
      try {
        const user = await apiLogin(email, password);
        if (!isMockApi) {
          setServerUser(user);
          setServerAuthChecked(true);
          void refreshOrders();
          void refreshClaims();
        }
        return { ok: true, user, redirectTo: ROLE_HOME[user.role] };
      } catch (err) {
        if (err instanceof ApiError) {
          return { ok: false, message: err.message, requestId: err.requestId, status: err.status };
        }
        return { ok: false, message: "Đăng nhập không thành công" };
      }
    },
    [refreshOrders, refreshClaims],
  );

  const loginAsDemo = useCallback(async (role: UserRole): Promise<AuthActionResult> => {
    if (!isMockApi) {
      return {
        ok: false,
        message: "Tài khoản demo chỉ hoạt động khi ở chế độ API giả lập",
      };
    }
    try {
      const user = mockLoginAsDemo(role);
      return { ok: true, user, redirectTo: ROLE_HOME[user.role] };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiError ? err.message : "Không thể đăng nhập tài khoản demo",
      };
    }
  }, []);

  const registerAccount = useCallback(
    async (input: RegisterInput): Promise<AuthActionResult> => {
      setAuthNotice(null);
      try {
        const user = await apiRegister(input);
        if (!isMockApi) {
          setServerUser(user);
          setServerAuthChecked(true);
          void refreshOrders();
          void refreshClaims();
        }
        return { ok: true, user, redirectTo: ROLE_HOME[user.role] };
      } catch (err) {
        if (err instanceof ApiError) {
          return { ok: false, message: err.message, requestId: err.requestId, status: err.status };
        }
        return { ok: false, message: "Tạo tài khoản không thành công" };
      }
    },
    [refreshOrders, refreshClaims],
  );

  const logout = useCallback(async () => {
    ordersAbortRef.current?.abort();
    claimsAbortRef.current?.abort();
    await apiLogout();
    if (!isMockApi) {
      setServerUser(null);
      setServerOrders([]);
      setServerClaims([]);
      setServerOrdersError(null);
      setServerClaimsError(null);
      setAuthNotice(null);
    }
    setCaptureState((prev) => {
      revokeSlots(prev.slots);
      return { ...initialCaptureState, mockScenario: prev.mockScenario };
    });
  }, []);

  const createOrder = useCallback(
    async (input: CreateOrderInput): Promise<Order> => {
      const created = await apiCreateOrder(input);
      if (!isMockApi) {
        setServerOrders((prev) => upsertOrder(prev, created));
        void refreshOrders();
      }
      return created;
    },
    [refreshOrders],
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus): Promise<Order> => {
      const updated = await apiUpdateOrder(orderId, { status });
      if (!isMockApi) {
        setServerOrders((prev) => upsertOrder(prev, updated));
      }
      return updated;
    },
    [],
  );

  const updateOrderReturnIssues = useCallback(
    async (orderId: string, returnIssues: string[]): Promise<Order> => {
      const cleaned = Array.from(
        new Set(returnIssues.map((tag) => tag.trim()).filter(Boolean)),
      );
      if (cleaned.length === 0) {
        throw new ApiError("Cần giữ ít nhất 1 tình trạng lỗi cho đơn hàng", "validation_error", 400);
      }
      const updated = await apiUpdateOrder(orderId, { returnIssues: cleaned });
      if (!isMockApi) {
        setServerOrders((prev) => upsertOrder(prev, updated));
      }
      return updated;
    },
    [],
  );

  const deleteOrder = useCallback(async (orderId: string): Promise<void> => {
    await deleteOrderApi(orderId);
    if (!isMockApi) {
      setServerOrders((prev) => prev.filter((item) => item.id !== orderId));
    }
  }, []);

  const decideClaim = useCallback(
    async (
      claimId: string,
      decision: Exclude<SellerDecision, "pending">,
      note?: string,
    ): Promise<DecisionResponse> => {
      const response = await submitDecision(claimId, { decision, note });
      if (!isMockApi) {
        setServerClaims((prev) => upsertClaim(prev, response.claim));
        if (response.order) {
          const nextOrder = response.order;
          setServerOrders((prev) => upsertOrder(prev, nextOrder));
        }
        await Promise.all([refreshClaims(), refreshOrders()]);
      }
      return response;
    },
    [refreshClaims, refreshOrders],
  );

  const resetDemoData = useCallback(() => {
    if (!isMockApi) return;
    mockResetDemoData();
  }, []);

  const startClaim = useCallback((orderId: string, description: string, challenge: Challenge) => {
    if (isMockApi) {
      mockClearLastResult();
    }
    const steps = buildCaptchaSteps(challenge);
    setCaptureState((prev) => {
      revokeSlots(prev.slots);
      return {
        ...prev,
        orderId,
        description,
        challenge,
        steps,
        slots: emptySlots(),
        activeClaimId: undefined,
        result: undefined,
      };
    });
  }, []);

  const renewChallenge = useCallback((challenge: Challenge) => {
    const steps = buildCaptchaSteps(challenge);
    setCaptureState((prev) => {
      revokeSlots(prev.slots);
      return {
        ...prev,
        challenge,
        steps,
        slots: emptySlots(),
        activeClaimId: undefined,
        result: undefined,
      };
    });
  }, []);

  const setPhotoAt = useCallback((index: number, photo: CapturedPhoto) => {
    if (index < 0 || index >= CAPTCHA_SLOT_COUNT) return;
    setCaptureState((prev) => {
      const next: PhotoSlots = [...prev.slots] as PhotoSlots;
      const existing = next[index];
      if (existing) URL.revokeObjectURL(existing.url);
      next[index] = photo;
      return { ...prev, slots: next };
    });
  }, []);

  const addPhoto = useCallback((photo: CapturedPhoto) => {
    setCaptureState((prev) => {
      const firstEmpty = prev.slots.findIndex((item) => item === null);
      if (firstEmpty === -1) return prev;
      const next: PhotoSlots = [...prev.slots] as PhotoSlots;
      next[firstEmpty] = photo;
      return { ...prev, slots: next };
    });
  }, []);

  const removePhoto = useCallback((index: number) => {
    if (index < 0 || index >= CAPTCHA_SLOT_COUNT) return;
    setCaptureState((prev) => {
      const next: PhotoSlots = [...prev.slots] as PhotoSlots;
      const target = next[index];
      if (target) URL.revokeObjectURL(target.url);
      next[index] = null;
      return { ...prev, slots: next };
    });
  }, []);

  const setResult = useCallback(
    async (
      result: ClaimResult,
      options?: { claimId?: string; claim?: Claim },
    ): Promise<string | undefined> => {
      if (isMockApi) {
        const activePhotos = captureState.slots.filter((p): p is CapturedPhoto => p !== null);
        const createdClaimId = await mockRecordVerifiedClaim({
          orderId: captureState.orderId,
          description: captureState.description,
          steps: captureState.steps,
          photos: activePhotos,
          result,
        });
        setCaptureState((prev) => ({
          ...prev,
          activeClaimId: createdClaimId,
          result,
        }));
        return createdClaimId;
      }

      // API mode: không ghi claim/order hay ảnh vào localStorage, giữ result tạm trong bộ nhớ và làm mới từ server.
      const claimId = options?.claim?.claimId ?? options?.claimId;
      if (options?.claim) {
        const serverClaim = options.claim;
        setServerClaims((prev) => upsertClaim(prev, serverClaim));
      }
      setCaptureState((prev) => ({
        ...prev,
        activeClaimId: claimId,
        result,
      }));
      void refreshClaims();
      void refreshOrders();
      return claimId;
    },
    [captureState.description, captureState.orderId, captureState.slots, captureState.steps, refreshClaims, refreshOrders],
  );

  const setMockScenario = useCallback((mockScenario: MockScenario) => {
    setCaptureState((prev) => ({ ...prev, mockScenario }));
  }, []);

  const reset = useCallback(() => {
    if (isMockApi) {
      mockClearLastResult();
    }
    setCaptureState((prev) => {
      revokeSlots(prev.slots);
      return { ...initialCaptureState, mockScenario: prev.mockScenario };
    });
  }, []);

  const restored =
    isMockApi && !captureState.challenge && !captureState.result && mockLastResult
      ? mockLastResult
      : null;

  const photos = useMemo(
    () => captureState.slots.filter((photo): photo is CapturedPhoto => photo !== null),
    [captureState.slots],
  );

  const currentUser = isMockApi ? mockUser : serverUser;
  const accounts = useMemo(
    () => (isMockApi ? mockAccounts : serverUser ? [serverUser] : EMPTY_USERS),
    [mockAccounts, serverUser],
  );
  const orders = isMockApi ? mockOrders : serverOrders;
  const claims = isMockApi ? mockClaims : serverClaims;
  const authChecked = isMockApi ? isHydrated : serverAuthChecked;

  const value = useMemo<ClaimStore>(
    () => ({
      ...captureState,
      ...(restored ?? {}),
      steps: restored?.steps ?? captureState.steps,
      photos,
      isHydrated,
      authChecked,
      authNotice,
      clearAuthNotice,
      currentUser,
      accounts,
      orders,
      ordersLoading: isMockApi ? false : serverOrdersLoading,
      ordersError: isMockApi ? null : serverOrdersError,
      claims,
      claimsLoading: isMockApi ? false : serverClaimsLoading,
      claimsError: isMockApi ? null : serverClaimsError,
      refreshOrders,
      refreshClaims,
      fetchOrderById,
      fetchClaimById,
      login,
      loginAsDemo,
      registerAccount,
      logout,
      createOrder,
      updateOrderStatus,
      updateOrderReturnIssues,
      deleteOrder,
      decideClaim,
      resetDemoData,
      startClaim,
      renewChallenge,
      setPhotoAt,
      addPhoto,
      removePhoto,
      setResult,
      setMockScenario,
      reset,
    }),
    [
      captureState,
      restored,
      photos,
      isHydrated,
      authChecked,
      authNotice,
      clearAuthNotice,
      currentUser,
      accounts,
      orders,
      serverOrdersLoading,
      serverOrdersError,
      claims,
      serverClaimsLoading,
      serverClaimsError,
      refreshOrders,
      refreshClaims,
      fetchOrderById,
      fetchClaimById,
      login,
      loginAsDemo,
      registerAccount,
      logout,
      createOrder,
      updateOrderStatus,
      updateOrderReturnIssues,
      deleteOrder,
      decideClaim,
      resetDemoData,
      startClaim,
      renewChallenge,
      setPhotoAt,
      addPhoto,
      removePhoto,
      setResult,
      setMockScenario,
      reset,
    ],
  );

  return <ClaimContext.Provider value={value}>{children}</ClaimContext.Provider>;
}

export function useClaim() {
  const store = useContext(ClaimContext);
  if (!store) throw new Error("useClaim phải nằm trong <ClaimProvider>");
  return store;
}
