'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@gamezone/shared';
import { api } from './api';
import { SOCKET_URL } from './config';

export interface RoundView {
  period: string;
  mode: string;
  startsAt: string;
  locksAt: string;
  endsAt: string;
  seedHash: string;
  seed: string | null;
  result: number | null;
  status: 'OPEN' | 'LOCKED' | 'SETTLED';
}

export interface RoundResult {
  period: string;
  result: number;
  seed: string;
}

/**
 * Keeps the current round in sync.
 *
 * The socket is a convenience, not the authority: every value here also exists in the
 * REST API, and a reconnect refetches rather than trusting whatever arrived last. If the
 * socket never connects the game still works, just with a slower refresh.
 */
export function useColourRound(mode: string) {
  const [round, setRound] = useState<RoundView | null>(null);
  const [history, setHistory] = useState<RoundView[]>([]);
  // Kept separately from `round`: the scheduler opens the next round the moment one
  // settles, so a result held on the round object would flash past unread.
  const [lastResult, setLastResult] = useState<RoundResult | null>(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [current, past] = await Promise.all([
        api<RoundView | null>(`/games/colour/${mode}/current`),
        api<RoundView[]>(`/games/colour/${mode}/history?take=20`),
      ]);
      if (cancelled) return;
      setRound(current);
      setHistory(past);

      const settled = past.find((entry) => entry.result !== null);
      if (settled) {
        setLastResult((existing) =>
          existing && existing.period >= settled.period
            ? existing
            : { period: settled.period, result: settled.result as number, seed: settled.seed ?? '' },
        );
      }
    }

    void load();

    const socket = io(`${SOCKET_URL}/colour`, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('subscribe', { mode });
      // A reconnect may have missed events; refetch rather than guess.
      void load();
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on(SOCKET_EVENTS.roundOpen, (next: RoundView) => {
      if (next.mode === mode) setRound(next);
    });

    socket.on(SOCKET_EVENTS.roundLock, ({ period }: { period: string }) => {
      setRound((current) =>
        current && current.period === period ? { ...current, status: 'LOCKED' } : current,
      );
    });

    socket.on(SOCKET_EVENTS.roundResult, (payload: RoundResult) => {
      setLastResult(payload);
      setRound((current) =>
        current && current.period === payload.period
          ? { ...current, status: 'SETTLED', result: payload.result, seed: payload.seed }
          : current,
      );
      setHistory((current) => {
        if (current.some((r) => r.period === payload.period)) return current;
        const settled = {
          period: payload.period,
          mode,
          startsAt: '',
          locksAt: '',
          endsAt: '',
          seedHash: '',
          seed: payload.seed,
          result: payload.result,
          status: 'SETTLED' as const,
        };
        return [settled, ...current].slice(0, 20);
      });
    });

    // Safety net: if the socket is down, the clock still advances.
    const poll = setInterval(() => {
      if (!socketRef.current?.connected) void load();
    }, 5_000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      socket.close();
    };
  }, [mode]);

  return { round, history, lastResult, connected };
}

/** Milliseconds left until `iso`, ticking once a second. */
export function useCountdown(iso: string | undefined): number {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!iso) return;
    const target = new Date(iso).getTime();
    const tick = () => setRemaining(target - Date.now());
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [iso]);

  return remaining;
}
