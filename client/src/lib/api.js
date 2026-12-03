// Tiny fetch wrapper for the Express API.
//
// - Same address (development with the Vite proxy, or Express serving the built site):
//   requests go to /api and the session is an httpOnly cookie.
// - Separate address (website on GitHub Pages, API on Render): VITE_API_URL points to
//   the API and the session token is kept in this browser and sent as a Bearer header.
const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const TOKEN_KEY = "liu_session";

const storage = {
  get: () => {
    try {
      return API_URL ? localStorage.getItem(TOKEN_KEY) : null;
    } catch {
      return null;
    }
  },
  set: (token) => {
    try {
      if (!API_URL) return;
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* private mode: the session simply ends with the tab */
    }
  },
};

export class ApiError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, body) {
  const token = storage.get();
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: "include",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }
  if (response.status === 204) {
    if (path === "/auth/logout") storage.set(null);
    return null;
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const details = Array.isArray(data?.details) ? data.details : undefined;
    const error = new ApiError(response.status, data?.message || `Request failed (${response.status}).`, data?.details?.code, details);
    // Let the session layer react: expired sign-in, or a temporary password that must be changed.
    if (response.status === 401 && !path.startsWith("/auth/")) {
      storage.set(null);
      window.dispatchEvent(new Event("auth:expired"));
    }
    if (error.code === "PASSWORD_CHANGE_REQUIRED") window.dispatchEvent(new Event("auth:password"));
    throw error;
  }
  if (data?.token) storage.set(data.token);
  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body = {}) => request("POST", path, body),
  put: (path, body = {}) => request("PUT", path, body),
  patch: (path, body = {}) => request("PATCH", path, body),
  delete: (path) => request("DELETE", path),
};
