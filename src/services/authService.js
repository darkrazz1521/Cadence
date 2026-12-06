import { apiRequest, getStoredToken, setStoredToken } from './apiClient';

const AUTH_USER_KEY = 'cadence_auth_user_v1';

function readStoredUser() {
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStoredUser(user) {
  try {
    if (!user) {
      window.localStorage.removeItem(AUTH_USER_KEY);
    } else {
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    }
  } catch {
    // Ignore storage errors
  }
}

export const authService = {
  getStoredSession() {
    const token = getStoredToken();
    const user = readStoredUser();
    return token && user ? { token, user } : { token: null, user: null };
  },

  clearSession() {
    setStoredToken(null);
    writeStoredUser(null);
  },

  async register({ name, email, password }) {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { name, email, password },
      token: null,
    });
    setStoredToken(data.token);
    writeStoredUser(data.user);
    return data;
  },

  async login({ email, password }) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      token: null,
    });
    setStoredToken(data.token);
    writeStoredUser(data.user);
    return data;
  },

  async logout() {
    const token = getStoredToken();
    try {
      if (token) {
        await apiRequest('/api/auth/logout', { method: 'POST', token });
      }
    } catch {
      // Clear client session even if server logout fails or token already expired
    } finally {
      this.clearSession();
    }
  },

  async getMe() {
    const data = await apiRequest('/api/auth/me');
    writeStoredUser(data.user);
    return data.user;
  },

  async changePassword({ currentPassword, newPassword }) {
    const data = await apiRequest('/api/auth/password', {
      method: 'PATCH',
      body: { currentPassword, newPassword },
      skipUnauthorizedHandler: true,
    });
    if (data.token) {
      setStoredToken(data.token);
    }
    if (data.user) {
      writeStoredUser(data.user);
    }
    return data;
  },

  async deleteAccount({ password }) {
    const data = await apiRequest('/api/auth/account', {
      method: 'DELETE',
      body: { password },
      skipUnauthorizedHandler: true,
    });
    this.clearSession();
    return data;
  },
};
