import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  fetchGoogleUserProfile,
  requestGoogleAccessToken,
  revokeGoogleToken,
} from '../lib/googleAuth';
import type { GoogleUserProfile, ThemeMode } from '../types';

const AUTH_SESSION_KEY = 'cxr_google_auth_session_v1';
const THEME_STORAGE_KEY = 'cxr_theme_mode_v1';

interface PersistedAuthSession {
  user: GoogleUserProfile;
  accessToken: string;
  expiresAt: number;
}

interface AuthContextValue {
  user: GoogleUserProfile | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  tokenExpired: boolean;
  authError: string | null;
  theme: ThemeMode;
  login: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  logout: () => void;
  markTokenExpired: () => void;
  clearAuthError: () => void;
  toggleTheme: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

function loadPersistedSession(): PersistedAuthSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAuthSession>;
    if (!parsed.user || !parsed.accessToken || !parsed.expiresAt) return null;
    return parsed as PersistedAuthSession;
  } catch {
    return null;
  }
}

function persistSession(session: PersistedAuthSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } else {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialSession = useMemo(() => loadPersistedSession(), []);
  const initialExpired = Boolean(initialSession && Date.now() >= initialSession.expiresAt);

  const [user, setUser] = useState<GoogleUserProfile | null>(initialSession?.user ?? null);
  const [accessToken, setAccessToken] = useState<string | null>(
    initialSession && !initialExpired ? initialSession.accessToken : null
  );
  const [expiresAt, setExpiresAt] = useState<number>(initialSession?.expiresAt ?? 0);
  const [tokenExpired, setTokenExpired] = useState<boolean>(initialExpired);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  // Watch token expiration passively so user sees "Perbarui Sesi Google" smoothly
  useEffect(() => {
    if (!user || !expiresAt || tokenExpired) return;
    const remainingMs = expiresAt - Date.now();
    if (remainingMs <= 0) {
      setTokenExpired(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setTokenExpired(true);
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [user, expiresAt, tokenExpired]);

  const login = useCallback(async () => {
    setIsAuthLoading(true);
    setAuthError(null);
    try {
      const tokenResult = await requestGoogleAccessToken('select_account');
      const profile = await fetchGoogleUserProfile(tokenResult.accessToken);
      const session: PersistedAuthSession = {
        user: profile,
        accessToken: tokenResult.accessToken,
        expiresAt: tokenResult.expiresAt,
      };
      setUser(profile);
      setAccessToken(tokenResult.accessToken);
      setExpiresAt(tokenResult.expiresAt);
      setTokenExpired(false);
      persistSession(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      setAuthError(msg);
      throw err;
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    setIsAuthLoading(true);
    setAuthError(null);
    try {
      const tokenResult = await requestGoogleAccessToken('');
      const profile = await fetchGoogleUserProfile(tokenResult.accessToken);
      const session: PersistedAuthSession = {
        user: profile,
        accessToken: tokenResult.accessToken,
        expiresAt: tokenResult.expiresAt,
      };
      setUser(profile);
      setAccessToken(tokenResult.accessToken);
      setExpiresAt(tokenResult.expiresAt);
      setTokenExpired(false);
      persistSession(session);
      return tokenResult.accessToken;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui sesi Google.';
      setAuthError(msg);
      return null;
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    if (accessToken) {
      revokeGoogleToken(accessToken);
    }
    setUser(null);
    setAccessToken(null);
    setExpiresAt(0);
    setTokenExpired(false);
    setAuthError(null);
    persistSession(null);
  }, [accessToken]);

  const markTokenExpired = useCallback(() => {
    setTokenExpired(true);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isAuthenticated: Boolean(user),
      isAuthLoading,
      tokenExpired,
      authError,
      theme,
      login,
      refreshSession,
      logout,
      markTokenExpired,
      clearAuthError,
      toggleTheme,
    }),
    [
      user,
      accessToken,
      isAuthLoading,
      tokenExpired,
      authError,
      theme,
      login,
      refreshSession,
      logout,
      markTokenExpired,
      clearAuthError,
      toggleTheme,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
