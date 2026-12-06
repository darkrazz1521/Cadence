import { create } from 'zustand';
import { setUnauthorizedHandler } from '../services/apiClient';
import { authService } from '../services/authService';
import { storageService } from '../services/storageService';

const stored = authService.getStoredSession();
const hasStoredSession = Boolean(stored.token && stored.user);

export const useAuthStore = create((set, get) => ({
  user: stored.user,
  token: stored.token,
  isAuthenticated: hasStoredSession,
  isSubmitting: false,
  isCheckingSession: Boolean(stored.token),
  authError: null,
  // Top-level screen routing: first-time & logged-out visitors land on 'home'
  appScreen: hasStoredSession ? 'app' : 'home', // 'home' | 'auth' | 'app'
  authModalOpen: false,
  authModalMode: 'login', // 'login' | 'register'
  accountSettingsOpen: false,
  accountSettingsTab: 'profile', // 'profile' | 'data' | 'danger'

  setAppScreen: (appScreen) => set({ appScreen, authError: null }),

  openAccountSettings: (tab = null) =>
    set((state) => ({
      accountSettingsOpen: true,
      accountSettingsTab: tab || (state.isAuthenticated ? 'profile' : 'data'),
      authError: null,
    })),

  setAccountSettingsTab: (tab) => set({ accountSettingsTab: tab, authError: null }),

  closeAccountSettings: () => set({ accountSettingsOpen: false, authError: null }),

  enterWorkspaceAsGuest: () =>
    set({ appScreen: 'app', authModalOpen: false, authError: null }),

  openAuthModal: (mode = 'login') =>
    set({
      appScreen: 'auth',
      authModalOpen: true,
      authModalMode: mode,
      authError: null,
    }),

  closeAuthModal: () =>
    set((state) => ({
      authModalOpen: false,
      authError: null,
      appScreen: state.appScreen === 'auth' ? 'home' : state.appScreen,
    })),

  setAuthModalMode: (mode) => set({ authModalMode: mode, authError: null }),

  clearAuthError: () => set({ authError: null }),

  initSession: async () => {
    const { token } = get();
    if (!token) {
      set({ isCheckingSession: false, isAuthenticated: false, user: null });
      return false;
    }
    try {
      const user = await authService.getMe();
      set({ user, isAuthenticated: true, isCheckingSession: false });
      return true;
    } catch (err) {
      // If token was rejected (401), clear session cleanly; if network offline, retain cached view
      if (err?.status === 401) {
        authService.clearSession();
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          isCheckingSession: false,
        });
      } else {
        set({ isCheckingSession: false });
      }
      return false;
    }
  },

  register: async ({ name, email, password, importGuestTasks = true }) => {
    set({ isSubmitting: true, authError: null });
    try {
      const data = await authService.register({ name, email, password });

      if (importGuestTasks) {
        const localTasks = storageService.peekExistingLocalTasks();
        if (localTasks.length > 0) {
          try {
            await storageService.bulkImportCloudTasks(localTasks);
          } catch {
            // Non-fatal if guest import fails; account creation still succeeded
          }
        }
      }

      set({
        user: data.user,
        token: data.token,
        isAuthenticated: true,
        isSubmitting: false,
        appScreen: 'app',
        authModalOpen: false,
        authError: null,
      });
      return { ok: true, user: data.user };
    } catch (err) {
      set({
        isSubmitting: false,
        authError: err.message || 'Registration failed. Please try again.',
      });
      return { ok: false, error: err.message };
    }
  },

  login: async ({ email, password, importGuestTasks = false }) => {
    set({ isSubmitting: true, authError: null });
    try {
      const data = await authService.login({ email, password });

      if (importGuestTasks) {
        const localTasks = storageService.peekExistingLocalTasks();
        if (localTasks.length > 0) {
          try {
            await storageService.bulkImportCloudTasks(localTasks);
          } catch {
            // Ignore non-fatal import issues
          }
        }
      }

      set({
        user: data.user,
        token: data.token,
        isAuthenticated: true,
        isSubmitting: false,
        appScreen: 'app',
        authModalOpen: false,
        authError: null,
      });
      return { ok: true, user: data.user };
    } catch (err) {
      set({
        isSubmitting: false,
        authError: err.message || 'Sign in failed. Please check your credentials.',
      });
      return { ok: false, error: err.message };
    }
  },

  logout: async () => {
    await authService.logout();
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      appScreen: 'home',
      accountSettingsOpen: false,
      authError: null,
    });
  },

  changePassword: async ({ currentPassword, newPassword }) => {
    set({ isSubmitting: true, authError: null });
    try {
      const data = await authService.changePassword({ currentPassword, newPassword });
      set({
        user: data.user || get().user,
        token: data.token || get().token,
        isSubmitting: false,
        authError: null,
      });
      return { ok: true, message: data.message || 'Password updated successfully.' };
    } catch (err) {
      if (
        err?.status === 401 &&
        /session|token|account no longer exists|recently changed/i.test(err.message || '')
      ) {
        get().handleSessionExpired(err.message);
        set({ isSubmitting: false });
        return { ok: false, error: err.message };
      }
      set({
        isSubmitting: false,
        authError: err.message || 'Failed to update password.',
      });
      return { ok: false, error: err.message || 'Failed to update password.' };
    }
  },

  deleteAccount: async ({ password }) => {
    set({ isSubmitting: true, authError: null });
    try {
      const data = await authService.deleteAccount({ password });
      set({
        user: null,
        token: null,
        isAuthenticated: false,
        isSubmitting: false,
        accountSettingsOpen: false,
        appScreen: 'home',
        authError: null,
      });
      return { ok: true, message: data.message };
    } catch (err) {
      if (
        err?.status === 401 &&
        /session|token|account no longer exists|recently changed/i.test(err.message || '')
      ) {
        get().handleSessionExpired(err.message);
        set({ isSubmitting: false });
        return { ok: false, error: err.message };
      }
      set({
        isSubmitting: false,
        authError: err.message || 'Failed to delete account.',
      });
      return { ok: false, error: err.message || 'Failed to delete account.' };
    }
  },

  handleSessionExpired: (message) => {
    authService.clearSession();
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      accountSettingsOpen: false,
      authError: message || 'Session expired. Please sign in again.',
      appScreen: 'auth',
      authModalOpen: true,
      authModalMode: 'login',
    });
  },
}));

setUnauthorizedHandler((msg) => {
  useAuthStore.getState().handleSessionExpired(msg);
});
