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
import { ApiError, api, setAccessToken } from './api';

export interface Player {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  balance: string;
  referralCode: string;
  createdAt: string;
}

interface AuthValue {
  player: Player | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  signOut: () => Promise<void>;
  setBalance: (balance: string) => void;
  refreshPlayer: () => Promise<void>;
}

export interface SignUpInput {
  username: string;
  password: string;
  email?: string;
  referralCode?: string;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);

  // The refresh token lives in an httpOnly cookie, so a reload can restore the session
  // without ever putting a long-lived token in JavaScript's reach.
  //
  // Restoring a session is not an attempt at anything, so a request that never got an
  // answer — offline, a dropped connection, a 429 because this IP shares a router with
  // everyone else on it, a restarting API — must not read as "signed out". Only the
  // server actually rejecting the cookie means that. Anything else is retried, and the
  // screen keeps waiting instead of throwing a signed-in player at the sign-in sheet.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (let attempt = 0; !cancelled; attempt++) {
        try {
          const session = await api<Player & { accessToken: string }>('/auth/refresh', {
            method: 'POST',
          });
          if (cancelled) return;
          setAccessToken(session.accessToken);
          setPlayer(session);
          break;
        } catch (error) {
          if (cancelled) return;
          const status = error instanceof ApiError ? error.status : 0;
          const rejected = status === 401 || status === 403;
          if (rejected || attempt === 2) {
            setPlayer(null);
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const session = await api<Player & { accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAccessToken(session.accessToken);
    setPlayer(session);
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    const session = await api<Player & { accessToken: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...input, acceptedTerms: true, confirmedAge: true }),
    });
    setAccessToken(session.accessToken);
    setPlayer(session);
  }, []);

  const signOut = useCallback(async () => {
    await api<void>('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAccessToken(null);
    setPlayer(null);
  }, []);

  const setBalance = useCallback((balance: string) => {
    // Returning the same object when nothing changed matters: a new object every time
    // makes `player` a new identity, and any effect depending on it runs again. That is
    // how a screen that reads the wallet and writes the balance back spins forever.
    setPlayer((current) =>
      current && current.balance !== balance ? { ...current, balance } : current,
    );
  }, []);

  const refreshPlayer = useCallback(async () => {
    const wallet = await api<{ balance: string }>('/wallet');
    setBalance(wallet.balance);
  }, [setBalance]);

  const value = useMemo(
    () => ({ player, loading, signIn, signUp, signOut, setBalance, refreshPlayer }),
    [player, loading, signIn, signUp, signOut, setBalance, refreshPlayer],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
