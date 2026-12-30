export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  // Enforce HTTPS in production builds except explicit loopback dev endpoints
  const isLoopback = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw);
  if (raw.startsWith("https://") || isLoopback) {
    return raw;
  }
  if (import.meta.env.PROD) {
    console.warn("Ignoring insecure non-HTTPS VITE_API_BASE_URL in production build.");
    return "";
  }
  return raw;
}

export const API_BASE_URL = resolveApiBaseUrl();
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;

let nativeBearerToken: string | null = null;
export function setNativeBearerToken(token: string | null) {
  nativeBearerToken = token;
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (!headers.has("X-Requested-With")) {
    headers.set("X-Requested-With", "rise-os");
  }
  if (nativeBearerToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${nativeBearerToken}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = !init.signal ? new AbortController() : null;
  const timeoutId = controller
    ? window.setTimeout(() => controller.abort(), DEFAULT_REQUEST_TIMEOUT_MS)
    : null;

  let res: Response;
  try {
    const targetUrl = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
    res = await fetch(targetUrl, {
      ...init,
      method,
      headers,
      credentials: "include",
      signal: init.signal ?? controller?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        0,
        init.signal
          ? "Request cancelled."
          : "Request timed out. Please check your connection and try again."
      );
    }
    throw new ApiError(
      0,
      navigator.onLine
        ? "Could not reach the RISE OS server. Please verify the backend is running."
        : "You are offline. Changes cannot be saved until you reconnect."
    );
  } finally {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }
  }

  if (res.status === 401 && !path.startsWith("/api/auth/login") && !path.startsWith("/api/auth/register")) {
    if (path !== "/api/auth/me" && onUnauthorized) {
      onUnauthorized();
    }
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

  if (!res.ok) {
    const msg =
      (payload && typeof payload === "object" && "detail" in payload
        ? typeof payload.detail === "string"
          ? payload.detail
          : Array.isArray(payload.detail)
          ? payload.detail.map((d: { msg?: string }) => d.msg || "Invalid input").join(". ")
          : `Request failed (${res.status})`
        : `Request failed (${res.status})`);
    throw new ApiError(res.status, msg);
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown, options?: { signal?: AbortSignal }) =>
    request<T>(path, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: options?.signal,
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body !== undefined ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "DELETE", body: body !== undefined ? JSON.stringify(body) : undefined }),
};
