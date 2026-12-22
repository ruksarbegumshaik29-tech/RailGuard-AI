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
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth = false, suppressUnauthorizedEvent = false, headers: customHeaders, ...fetchOptions } = options;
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

  const res = await fetch(`${API_BASE}${path}`, {
    ...fetchOptions,
    headers,
  });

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
    }),
  runFogRippleDemo: () =>
    request<SimulateResponse>("/api/demo/fog-ripple", { method: "POST" }),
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
};
