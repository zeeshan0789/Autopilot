
const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3001";

export const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL ?? "http://127.0.0.1:8000";
const TOKEN_KEY = "autopilot_token";


export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? sessionStorage.setItem(TOKEN_KEY, token) : sessionStorage.removeItem(TOKEN_KEY);

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};


let demo = false;
export const setDemoMode = (on) => {
  demo = on;
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body, query } = {}) {
  if (demo) {
    if (method !== "GET") {
      throw new ApiError(403, "This is a demo with sample data. Create an account to try it for real.");
    }
    const { demoResponse } = await import("./demo.js");
    return demoResponse(path, query);
  }

  const url = new URL(path, API_URL);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }

  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, `Cannot reach the web API at ${API_URL}. Is it running?`);
  }

  const data = await response.json().catch(() => ({}));
  const message = data.error ?? `request failed (${response.status})`;

  if (token && (response.status === 401 || (response.status === 403 && /suspended/i.test(message)))) {
    onUnauthorized();
  }
  if (!response.ok) throw new ApiError(response.status, message);
  return data;
}