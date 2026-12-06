const AUTH_TOKEN_KEY = 'cadence_auth_token_v1';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (!token) {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    } else {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(
  path,
  { method = 'GET', body, token, skipUnauthorizedHandler = false } = {}
) {
  const authToken = token !== undefined ? token : getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Unable to reach the server. Check your connection or backend status.', 0);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (
      !skipUnauthorizedHandler &&
      response.status === 401 &&
      unauthorizedHandler &&
      authToken
    ) {
      unauthorizedHandler(data.error || 'Session expired. Please sign in again.');
    }
    throw new ApiError(data.error || `Request failed (${response.status})`, response.status);
  }

  return data;
}
