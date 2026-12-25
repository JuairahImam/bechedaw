'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { apiFetch, refreshAccessToken } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { clearAccessToken } from '@/lib/token-store';
import type { Profile } from '@/lib/types';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  profile: Profile | null;
  reloadProfile: () => Promise<Profile | null>;
  syncSession: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = authClient.useSession();
  const sessionUserId = session?.user?.id ?? null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [resolvedFor, setResolvedFor] = useState<string | null | undefined>(undefined);
  const [resolving, setResolving] = useState(false);

  const loadProfile = useCallback(async (): Promise<Profile | null> => {
    const token = await refreshAccessToken();
    if (!token) {
      setProfile(null);
      return null;
    }
    try {
      const res = await apiFetch<{ success: true; data: { profile: Profile } }>(
        '/api/v1/me/profile',
      );
      setProfile(res.data.profile);
      setResolvedFor(res.data.profile.id);
      return res.data.profile;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!sessionUserId) {
      clearAccessToken();
      return;
    }
    let cancelled = false;
    void (async () => {
      const token = await refreshAccessToken();
      if (cancelled) return;
      if (!token) {
        setProfile(null);
        setResolvedFor(sessionUserId);
        return;
      }
      try {
        const res = await apiFetch<{ success: true; data: { profile: Profile } }>(
          '/api/v1/me/profile',
        );
        if (cancelled) return;
        setProfile(res.data.profile);
        setResolvedFor(res.data.profile.id);
      } catch {
        if (!cancelled) {
          setProfile(null);
          setResolvedFor(sessionUserId);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPending, sessionUserId]);

  const reloadProfile = useCallback(async () => loadProfile(), [loadProfile]);

  const syncSession = useCallback(async (): Promise<boolean> => {
    setResolving(true);
    try {
      await refetch();
      const loaded = await loadProfile();
      if (!loaded) {
        clearAccessToken();
        setProfile(null);
        return false;
      }
      return true;
    } finally {
      setResolving(false);
    }
  }, [refetch, loadProfile]);

  const signOutUser = useCallback(async () => {
    try {
      await authClient.signOut();
    } catch {
      // Sign-out is best-effort; local credentials are always cleared.
    }
    clearAccessToken();
    setProfile(null);
    await refetch().catch(() => undefined);
  }, [refetch]);

  const visibleProfile = sessionUserId && resolvedFor === sessionUserId ? profile : null;
  const status: AuthStatus =
    resolving || isPending || (sessionUserId !== null && resolvedFor !== sessionUserId)
      ? 'loading'
      : sessionUserId && visibleProfile
        ? 'authenticated'
        : 'unauthenticated';

  const value = useMemo<AuthContextValue>(
    () => ({ status, profile: visibleProfile, reloadProfile, syncSession, signOutUser }),
    [status, visibleProfile, reloadProfile, syncSession, signOutUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
