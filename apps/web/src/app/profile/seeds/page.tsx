'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface SeedPair {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

interface Revealed {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  betsPlayed: number;
  revealedAt: string | null;
}

export default function SeedsPage() {
  const { player } = useAuth();
  const [pair, setPair] = useState<SeedPair | null>(null);
  const [revealed, setRevealed] = useState<Revealed[]>([]);
  const [clientSeed, setClientSeed] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [active, history] = await Promise.all([
      api<SeedPair>('/games/originals/seeds'),
      api<Revealed[]>('/games/originals/seeds/revealed'),
    ]);
    setPair(active);
    setRevealed(history);
  }, []);

  useEffect(() => {
    if (player) void load();
  }, [player, load]);

  async function rotate() {
    setMessage(null);
    try {
      await api('/games/originals/seeds/rotate', {
        method: 'POST',
        body: JSON.stringify(clientSeed ? { clientSeed } : {}),
      });
      setMessage('Seeds rotated — your previous server seed is now revealed below');
      setClientSeed('');
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not rotate your seeds');
    }
  }

  if (!player) {
    return <p className="px-4 py-6 text-sm text-ink-muted">Sign in to see your seeds.</p>;
  }

  return (
    <div className="space-y-5 px-4 py-4">
      <header>
        <h1 className="text-xl font-bold">Seeds and fairness</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Dice, Mines, Limbo, Plinko and Keno results come from your client seed, our server seed
          and a counter. You see the hash of our seed before you play and the seed itself when you
          rotate, so you can check every bet you made with it.
        </p>
      </header>

      {pair ? (
        <section className="space-y-2 rounded-xl bg-surface-raised p-4 text-sm">
          <Row label="Server seed hash" value={pair.serverSeedHash} mono />
          <Row label="Your client seed" value={pair.clientSeed} mono />
          <Row label="Bets with this pair" value={String(pair.nonce)} />
        </section>
      ) : null}

      <section className="space-y-3 rounded-xl bg-surface-raised p-4">
        <h2 className="font-semibold">Rotate seeds</h2>
        <p className="text-sm text-ink-muted">
          Rotating reveals the current server seed and issues a new one. Set your own client seed
          if you want to choose it.
        </p>
        <input
          value={clientSeed}
          onChange={(event) => setClientSeed(event.target.value)}
          placeholder="New client seed (optional)"
          className="w-full rounded-lg bg-surface-sunken px-3 py-2.5 font-mono text-sm"
        />
        <button
          type="button"
          onClick={rotate}
          className="w-full rounded-full bg-game-violet py-2.5 text-sm font-semibold text-white"
        >
          Rotate and reveal
        </button>
        {message ? <p className="text-sm">{message}</p> : null}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink-muted">Revealed seeds</h2>
        {revealed.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Nothing revealed yet. Rotate your seeds to check your past bets.
          </p>
        ) : (
          <ul className="space-y-3">
            {revealed.map((entry) => (
              <li key={entry.serverSeedHash} className="space-y-1 rounded-xl bg-surface-raised p-3 text-sm">
                <Row label="Server seed" value={entry.serverSeed} mono />
                <Row label="Published hash" value={entry.serverSeedHash} mono />
                <Row label="Client seed" value={entry.clientSeed} mono />
                <Row label="Bets" value={String(entry.betsPlayed)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className={`text-right ${mono ? 'break-all font-mono text-[10px]' : 'font-semibold'}`}>
        {value}
      </span>
    </div>
  );
}
