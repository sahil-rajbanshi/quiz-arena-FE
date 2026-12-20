import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { authApi, usersApi } from '../api/client';
import {
  AUTH_STORAGE_KEY,
  clearSession,
  getSession,
  setSession,
  sessionFromAuthResponse,
  subscribeSession,
  syncFromStorage,
  takeSessionNotice,
  updateSessionUser,
  type AuthSession,
} from '../lib/authStore';
import { refreshAccessToken } from '../lib/refresh';
import type { LoginInput, PrivateUser, RegisterInput } from '../types/api';
import { useToast } from './ToastContext';

interface AuthContextValue {
  session: AuthSession | null;
  user: PrivateUser | null;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<PrivateUser>;
  register: (input: RegisterInput) => Promise<PrivateUser>;
  logout: () => Promise<void>;
  /** Replace the cached user after PATCH /users/me. */
  updateUser: (user: PrivateUser) => void;
  /** Fetch /users/me again (stats change after games). */
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(subscribeSession, getSession, getSession);
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  // Surface session-ending events (expired / reused refresh tokens) as a toast.
  useEffect(() => {
    return subscribeSession(() => {
      const notice = takeSessionNotice();
      if (notice) toastRef.current.error(notice);
    });
  }, []);

  // Keep tabs in sync (logging out in one tab logs out the others).
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === AUTH_STORAGE_KEY || event.key === null) syncFromStorage();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const userId = session?.user.id ?? null;

  // Refresh the cached profile whenever a session appears or the account changes.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    usersApi
      .me()
      .then(({ user }) => {
        if (!cancelled) updateSessionUser(user);
      })
      .catch(() => {
        // 401s are handled by the API layer (session cleared + notice toast).
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Proactively rotate the access token shortly before it expires. This keeps
  // REST calls and Socket.io handshakes seamless.
  const hasSession = Boolean(session);
  useEffect(() => {
    if (!hasSession) return;
    let cancelled = false;
    let timer: number | undefined;
    let extraDelay = 0;

    const schedule = () => {
      if (cancelled) return;
      const current = getSession();
      if (!current) return;
      const delay = Math.max(1500, current.refreshAt - Date.now()) + extraDelay;
      timer = window.setTimeout(async () => {
        if (cancelled) return;
        try {
          await refreshAccessToken();
          extraDelay = 0;
        } catch {
          // Rate limited or offline: back off, the next API call will retry.
          extraDelay = 30_000;
        }
        schedule();
      }, delay);
    };

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const current = getSession();
      if (current && Date.now() >= current.refreshAt) {
        refreshAccessToken().catch(() => {});
      }
    };

    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [hasSession]);

  const login = useCallback(async (input: LoginInput) => {
    const data = await authApi.login(input);
    setSession(sessionFromAuthResponse(data));
    return data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await authApi.register(input);
    setSession(sessionFromAuthResponse(data));
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const current = getSession();
    if (current?.refreshToken) {
      try {
        await authApi.logout(current.refreshToken);
      } catch {
        // Logging out locally always succeeds, even if the server call fails.
      }
    }
    clearSession();
  }, []);

  const updateUser = useCallback((user: PrivateUser) => {
    updateSessionUser(user);
  }, []);

  const refreshProfile = useCallback(async () => {
    const { user } = await usersApi.me();
    updateSessionUser(user);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      login,
      register,
      logout,
      updateUser,
      refreshProfile,
    }),
    [session, login, register, logout, updateUser, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
