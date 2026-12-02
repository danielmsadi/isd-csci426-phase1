// Tiny fetch wrapper. All requests go to the Express API under /api
// (Vite proxies it in development; Express serves both in production).
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(method, path, body) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new ApiError(response.status, data?.message || `Request failed (${response.status}).`, data?.details?.code);
    // Let the session layer react: expired sign-in, or a temporary password that must be changed.
    if (response.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event("auth:expired"));
    if (error.code === "PASSWORD_CHANGE_REQUIRED") window.dispatchEvent(new Event("auth:password"));
    throw error;
  }
  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body = {}) => request("POST", path, body),
  put: (path, body = {}) => request("PUT", path, body),
  patch: (path, body = {}) => request("PATCH", path, body),
  delete: (path) => request("DELETE", path),
};
