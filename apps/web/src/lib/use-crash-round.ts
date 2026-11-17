'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@gamezone/shared';
import { multiplierAt } from '@gamezone/game-math';
import { api } from './api';
import { SOCKET_URL } from './config';

export interface CrashRoundView {
  period: string;
  status: 'BETTING' | 'RUNNING' | 'CRASHED' | 'SETTLED';
  betsOpenAt: string;
  startsAt: string;
  startedAt: string | null;
  multiplier: number;
  crashPoint: number | null;
  roundHash: string | null;
  betCount: number;
  totalStaked: string;
}

/**
 * The server sends the round's start time once; the curve is drawn here from the same
 * growth function the server uses, so there is no per-frame traffic. Cash-outs are still
 * decided entirely by the server's clock.
 */
export interface CrashCashOut {
  period: string;
  username: string;
  multiplier: number;
  payout: string;
}

export function useCrashRound() {
  const [round, setRound] = useState<CrashRoundView | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const [history, setHistory] = useState<Array<{ period: string; crashPoint: number | null }>>([]);
  // Who has already left the round. The server broadcasts these; before this they were
  // dropped on the floor, so an auto cash-out was invisible to the player it belonged to.
  const [cashOuts, setCashOuts] = useState<CrashCashOut[]>([]);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const [version, setVersion] = useState(0);

  /** Re-reads the round, so counters that only the server knows stay honest. */
  const refresh = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [current, past] = await Promise.all([
        api<CrashRoundView | null>('/games/crash/current'),
        api<Array<{ period: string; crashPoint: number | null }>>('/games/crash/history?take=20'),
      ]);
      if (cancelled) return;
      setRound(current);
      setHistory(past);
    }

    void load();

    const socket = io(`${SOCKET_URL}/crash`, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      void load();
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on(SOCKET_EVENTS.crashBetting, (next: CrashRoundView) => {
      setRound(next);
      setCashOuts([]);
    });

    socket.on('crash:cashout', (payload: CrashCashOut) => {
      setCashOuts((current) =>
        current.some((entry) => entry.username === payload.username && entry.period === payload.period)
          ? current
          : [payload, ...current].slice(0, 20),
      );
    });

    socket.on(SOCKET_EVENTS.crashStart, ({ period, startedAt }: { period: string; startedAt: string }) => {
      setRound((current) =>
        current && current.period === period ? { ...current, status: 'RUNNING', startedAt } : current,
      );
    });

    socket.on(
      SOCKET_EVENTS.crashEnd,
      (payload: { period: string; crashPoint: number; roundHash: string }) => {
        setRound((current) =>
          current && current.period === payload.period
            ? { ...current, status: 'CRASHED', crashPoint: payload.crashPoint, roundHash: payload.roundHash }
            : current,
        );
        setHistory((current) =>
          current.some((r) => r.period === payload.period)
            ? current
            : [{ period: payload.period, crashPoint: payload.crashPoint }, ...current].slice(0, 20),
        );
      },
    );

    const poll = setInterval(() => {
      if (!socketRef.current?.connected) void load();
    }, 5_000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      socket.close();
    };
  }, []);

  // A refresh re-reads the round without disturbing the socket: a bet changes counters
  // that only the server knows, and reconnecting to learn them would be absurd.
  useEffect(() => {
    if (version === 0) return;
    let cancelled = false;
    void api<CrashRoundView | null>('/games/crash/current')
      .then((current) => {
        if (!cancelled && current) {
          setRound((existing) =>
            existing && existing.period === current.period
              ? { ...existing, betCount: current.betCount, totalStaked: current.totalStaked }
              : current,
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [version]);

  // Draw the curve locally rather than waiting for the server to tell us each step.
  useEffect(() => {
    if (round?.status !== 'RUNNING' || !round.startedAt) {
      setMultiplier(round?.crashPoint ?? 1);
      return;
    }
    const startedAt = new Date(round.startedAt).getTime();
    const frame = () => setMultiplier(multiplierAt(Date.now() - startedAt));
    frame();
    const timer = setInterval(frame, 60);
    return () => clearInterval(timer);
  }, [round?.status, round?.startedAt, round?.crashPoint]);

  return { round, multiplier, history, cashOuts, connected, refresh };
}
