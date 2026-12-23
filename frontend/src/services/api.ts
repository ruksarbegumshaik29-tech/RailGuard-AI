import type {
  ApiMessageResponse,
  AuthResponse,
  ForgotPasswordRequest,
  IncidentCreateRequest,
  IncidentRecord,
  LoginRequest,
  ModelMetrics,
  PredictRequest,
  PredictResponse,
  RippleRequest,
  RippleResponse,
  SignupRequest,
  SimulateRequest,
  SimulateResponse,
  SimulationHistoryRecord,
  StationRecord,
  TrainRecord,
  UserPublic,
} from "../types";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_BASE ||
  "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "railguard_auth_token";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type UnauthorizedHandler = (message: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function getStoredToken(): string | null {
  try {
    return (
      window.localStorage.getItem(TOKEN_STORAGE_KEY) ||
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function setStoredToken(token: string, remember: boolean): void {
  try {
    if (remember) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
}

export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function parseErrorMessage(rawText: string, statusText: string): string {
  if (!rawText) return statusText || "Request failed.";
  try {
    const data = JSON.parse(rawText) as {
      detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
      message?: string;
    };
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      return data.detail
        .map((item) => {
          const msg = item.msg ? item.msg.replace(/^Value error,\s*/i, "") : "Invalid input";
          return msg;
        })
        .join(" ");
    }
    if (typeof data.message === "string" && data.message.trim()) {
      return data.message;
    }
  } catch {
    // Fall back to plain text response
  }
  return rawText;
}

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  suppressUnauthorizedEvent?: boolean;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    skipAuth = false,
    suppressUnauthorizedEvent = false,
    timeoutMs = 20000,
    headers: customHeaders,
    signal: externalSignal,
    ...fetchOptions
  } = options;
  const headers = new Headers(customHeaders);

  if (!headers.has("Content-Type") && fetchOptions.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(408, `Request timed out after ${Math.round(timeoutMs / 1000)}s (${path}).`);
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  if (!res.ok) {
    const text = await res.text();
    const detail = parseErrorMessage(text, res.statusText);

    if (res.status === 401 && !skipAuth && !suppressUnauthorizedEvent) {
      clearStoredToken();
      if (unauthorizedHandler) {
        unauthorizedHandler(detail || "Session expired or invalid. Please log in again.");
      }
    }

    throw new ApiError(res.status, detail);
  }

  return res.json() as Promise<T>;
}

export const api = {
  baseUrl: API_BASE,
  health: () =>
    request<{ status: string; data_mode: string; version: string }>("/api/health", {
      skipAuth: true,
    }),

  auth: {
    signup: (payload: SignupRequest) =>
      request<UserPublic>("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify(payload),
        skipAuth: true,
      }),
    login: (payload: LoginRequest) =>
      request<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
        skipAuth: true,
      }),
    me: () =>
      request<UserPublic>("/api/auth/me", {
        suppressUnauthorizedEvent: true,
      }),
    logout: () =>
      request<ApiMessageResponse>("/api/auth/logout", {
        method: "POST",
        suppressUnauthorizedEvent: true,
      }),
    forgotPassword: (payload: ForgotPasswordRequest) =>
      request<ApiMessageResponse>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify(payload),
        skipAuth: true,
      }),
  },

  stations: () =>
    request<{ data_mode?: string; stations: StationRecord[] }>("/api/stations"),
  trains: () =>
    request<{ data_mode?: string; trains: TrainRecord[] }>("/api/trains"),
  modelMetrics: () => request<ModelMetrics>("/api/model/metrics"),
  predict: (payload: PredictRequest) =>
    request<PredictResponse>("/api/predict", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  ripple: (payload: RippleRequest) =>
    request<RippleResponse>("/api/ripple", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulate: (payload: SimulateRequest) =>
    request<SimulateResponse>("/api/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 60000,
    }),
  runFogRippleDemo: () =>
    request<SimulateResponse>("/api/demo/fog-ripple", {
      method: "POST",
      timeoutMs: 60000,
    }),
  conflicts: (payload: SimulateRequest) =>
    request("/api/conflicts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listIncidents: () => request<IncidentRecord[]>("/api/incidents"),
  createIncident: (payload: IncidentCreateRequest) =>
    request<IncidentRecord>("/api/incident", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resolveIncident: (id: number) =>
    request<IncidentRecord>(`/api/incidents/${id}/resolve`, { method: "POST" }),
  history: () =>
    request<{ data_mode?: string; history: SimulationHistoryRecord[] }>("/api/simulation/history"),
  searchTrains: (query: string) =>
    request<{ data_mode?: string; query: string; count: number; trains: TrainRecord[] }>(
      `/api/trains/search?q=${encodeURIComponent(query)}`
    ),
  trainRoute: (trainId: string) =>
    request<{ data_mode?: string; train: TrainRecord; stations: Array<Record<string, unknown>> }>(
      `/api/trains/${encodeURIComponent(trainId)}/route`
    ),
  trainTracking: (
    trainId: string,
    params?: {
      start_station_code?: string;
      initial_delay_min?: number;
      weather_category?: string;
      rainfall_mm?: number;
      fog_severity?: number;
      step_index?: number;
      segment_progress?: number;
      persist?: boolean;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params?.start_station_code) qs.set("start_station_code", params.start_station_code);
    if (params?.initial_delay_min !== undefined) qs.set("initial_delay_min", String(params.initial_delay_min));
    if (params?.weather_category) qs.set("weather_category", params.weather_category);
    if (params?.rainfall_mm !== undefined) qs.set("rainfall_mm", String(params.rainfall_mm));
    if (params?.fog_severity !== undefined) qs.set("fog_severity", String(params.fog_severity));
    if (params?.step_index !== undefined) qs.set("step_index", String(params.step_index));
    if (params?.segment_progress !== undefined) qs.set("segment_progress", String(params.segment_progress));
    if (params?.persist !== undefined) qs.set("persist", String(params.persist));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<import("../types").TrainTrackingResponse>(
      `/api/trains/${encodeURIComponent(trainId)}/tracking${suffix}`
    );
  },
  trainTrackingHistory: (trainId: string, limit = 15) =>
    request<{ data_mode?: string; train_id: string; history: import("../types").TrainTrackingHistoryRecord[] }>(
      `/api/trains/${encodeURIComponent(trainId)}/tracking/history?limit=${limit}`
    ),
  simulateTrainStep: (
    trainId: string,
    params: {
      start_station_code?: string;
      initial_delay_min?: number;
      weather_category?: string;
      rainfall_mm?: number;
      fog_severity?: number;
      step_index: number;
      segment_progress?: number;
      persist?: boolean;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params.start_station_code) qs.set("start_station_code", params.start_station_code);
    if (params.initial_delay_min !== undefined) qs.set("initial_delay_min", String(params.initial_delay_min));
    if (params.weather_category) qs.set("weather_category", params.weather_category);
    if (params.rainfall_mm !== undefined) qs.set("rainfall_mm", String(params.rainfall_mm));
    if (params.fog_severity !== undefined) qs.set("fog_severity", String(params.fog_severity));
    qs.set("step_index", String(params.step_index));
    if (params.segment_progress !== undefined) qs.set("segment_progress", String(params.segment_progress));
    if (params.persist !== undefined) qs.set("persist", String(params.persist));
    return request<import("../types").TrainTrackingResponse>(
      `/api/trains/${encodeURIComponent(trainId)}/simulate-step?${qs.toString()}`,
      { method: "POST" }
    );
  },
  routes: (trainId?: string) =>
    request<{ data_mode?: string; routes: Array<Record<string, unknown>> }>(
      trainId ? `/api/routes?train_id=${encodeURIComponent(trainId)}` : "/api/routes"
    ),
  dashboardSummary: () =>
    request<import("../types").DashboardSummary>("/api/dashboard/summary"),
  modelValidation: () =>
    request<{ data_mode: string; model_label: string; validation: Record<string, unknown> }>(
      "/api/model/validation"
    ),
  predictionHistory: () =>
    request<{ data_mode?: string; history: import("../types").PredictionHistoryRecord[] }>(
      "/api/predictions/history"
    ),
  delayDnaHistory: () =>
    request<{ data_mode?: string; history: import("../types").DelayDNAHistoryRecord[] }>(
      "/api/delay-dna/history"
    ),
  recoveryPlans: () =>
    request<{ data_mode?: string; plans: import("../types").RecoveryPlanRecord[] }>(
      "/api/recovery/plans"
    ),
  whatIf: (payload: SimulateRequest) =>
    request<SimulateResponse>("/api/what-if", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 60000,
    }),
  whatIfHistory: () =>
    request<{ data_mode?: string; history: Array<Record<string, unknown>> }>("/api/what-if/history"),
  passengerImpact: (payload: SimulateRequest) =>
    request<import("../types").PassengerImpactSummary>("/api/passenger-impact", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  passengerImpactHistory: () =>
    request<{ data_mode?: string; history: Array<Record<string, unknown>> }>(
      "/api/passenger-impact/history"
    ),
  optimizeSmartSchedule: (payload: import("../types").SmartScheduleRequest) =>
    request<import("../types").SmartScheduleResponse>("/api/smart-schedule/optimize", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 30000,
    }),
  multiTrains: (params?: { weather_category?: string; rainfall_mm?: number; fog_severity?: number }) => {
    const qs = new URLSearchParams();
    if (params?.weather_category) qs.set("weather_category", params.weather_category);
    if (params?.rainfall_mm !== undefined) qs.set("rainfall_mm", String(params.rainfall_mm));
    if (params?.fog_severity !== undefined) qs.set("fog_severity", String(params.fog_severity));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{
      data_mode: string;
      corridor: string;
      count: number;
      trains: import("../types").MultiTrainRecord[];
    }>(`/api/smart-schedule/multi/trains${suffix}`, { timeoutMs: 30000 });
  },
  addMultiTrain: (payload: import("../types").MultiTrainCreateRequest) =>
    request<{ data_mode: string; train: import("../types").MultiTrainRecord }>(
      "/api/smart-schedule/multi/trains",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  removeMultiTrain: (trainId: string) =>
    request<{ data_mode: string; removed_id: string; removed_number: string; remaining_count: number }>(
      `/api/smart-schedule/multi/trains/${encodeURIComponent(trainId)}`,
      { method: "DELETE" }
    ),
  resetMultiTrains: () =>
    request<{ data_mode: string; count: number; trains: import("../types").MultiTrainRecord[] }>(
      "/api/smart-schedule/multi/trains/reset",
      { method: "POST" }
    ),
  detectMultiConflicts: (payload: import("../types").MultiTrainOptimizeRequest) =>
    request<import("../types").MultiTrainConflictResponse>("/api/smart-schedule/multi/conflicts", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 30000,
    }),
  optimizeMultiSchedule: (payload: import("../types").MultiTrainOptimizeRequest) =>
    request<import("../types").MultiTrainOptimizeResponse>("/api/smart-schedule/multi/optimize", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 60000,
    }),
  latestMultiSchedule: () =>
    request<{
      data_mode: string;
      has_latest: boolean;
      has_applied: boolean;
      latest: import("../types").MultiTrainOptimizeResponse | null;
      applied: import("../types").MultiTrainOptimizeResponse | null;
    }>("/api/smart-schedule/multi/latest"),
  applyMultiSchedule: () =>
    request<import("../types").MultiTrainApplyResponse>("/api/smart-schedule/multi/apply", {
      method: "POST",
      timeoutMs: 30000,
    }),
};
