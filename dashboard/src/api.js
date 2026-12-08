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

const wakingListeners = new Set();
export const onWaking = (listener) => {
  wakingListeners.add(listener);
  return () => wakingListeners.delete(listener);
};
const announce = (waking) => wakingListeners.forEach((listener) => listener(waking));

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isRemote = (url) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(String(url));
const WAKING_STATUSES = new Set([502, 503, 504]);

// A free server that sleeps answers 502, 503 or 504 (or cannot be reached at all) while it wakes up.
// Only a remote server is waited for: on this computer a server that is down should fail at once.
export async function fetchWithWake(
  url,
  options,
  { fetchImpl = (target, init) => fetch(target, init), wait = pause, remote = isRemote(url), tries = 8, delayMs = 6000 } = {},
) {
  for (let attempt = 1; ; attempt += 1) {
    let response = null;
    try {
      response = await fetchImpl(url, options);
    } catch {
      response = null;
    }
    const asleep = response === null || WAKING_STATUSES.has(response.status);
    if (!asleep || !remote || attempt >= tries) {
      if (attempt > 1) announce(false);
      return response;
    }
    if (attempt === 1) announce(true);
    await wait(delayMs);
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

  const response = await fetchWithWake(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response) throw new ApiError(0, `Cannot reach the web API at ${API_URL}. Is it running?`);

  const data = await response.json().catch(() => ({}));
  const message = data.error ?? `request failed (${response.status})`;
  if (token && (response.status === 401 || (response.status === 403 && /suspended/i.test(message)))) {
    onUnauthorized();
  }
  if (!response.ok) throw new ApiError(response.status, message);
  return data;
}