'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { colourResult, sha256Hex, verifyCommitment } from '@gamezone/game-math';
import { api } from '@/lib/api';

/**
 * Verification runs in the browser, in this page, using the same package the server
 * settles with. The API call only fetches the published seed and hash; the check itself
 * does not depend on anything the server says about the outcome.
 */
function Verifier() {
  const params = useSearchParams();
  const [period, setPeriod] = useState(params.get('period') ?? '');
  const [seed, setSeed] = useState('');
  const [seedHash, setSeedHash] = useState('');
  const [serverResult, setServerResult] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(target: string) {
    setError(null);
    try {
      const data = await api<{ seed: string; seedHash: string; storedResult: number }>(
        `/games/colour/verify/${target}`,
      );
      setSeed(data.seed);
      setSeedHash(data.seedHash);
      setServerResult(data.storedResult);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load that round');
    }
  }

  useEffect(() => {
    const initial = params.get('period');
    if (initial) void load(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const computed = seed && period ? colourResult(seed, period) : null;
  const hashOk = seed && seedHash ? verifyCommitment(seed, seedHash) : null;

  return (
    <div className="space-y-4 px-4 py-4">
      <header>
        <h1 className="text-xl font-bold">Verify a round</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every round publishes SHA-256 of its seed before betting opens, and the seed itself
          afterwards. This page recomputes the result in your browser.
        </p>
      </header>

      <div className="space-y-2">
        <label className="block text-sm">
          <span className="text-ink-muted">Round id</span>
          <input
            value={period}
            onChange={(event) => setPeriod(event.target.value.trim())}
            placeholder="2026111630S0041"
            className="mt-1 w-full rounded-lg border border-line bg-surface-sunken px-3 py-2 font-mono text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => void load(period)}
          className="btn-primary px-5 py-2 text-sm font-semibold text-white"
        >
          Fetch published seed
        </button>
      </div>

      {error ? <p className="text-sm text-game-red">{error}</p> : null}

      <label className="block text-sm">
        <span className="text-ink-muted">Revealed seed</span>
        <input
          value={seed}
          onChange={(event) => setSeed(event.target.value.trim())}
          className="mt-1 w-full rounded-lg border border-line bg-surface-sunken px-3 py-2 font-mono text-xs"
        />
      </label>

      <label className="block text-sm">
        <span className="text-ink-muted">Committed hash</span>
        <input
          value={seedHash}
          onChange={(event) => setSeedHash(event.target.value.trim())}
          className="mt-1 w-full rounded-lg border border-line bg-surface-sunken px-3 py-2 font-mono text-xs"
        />
      </label>

      {seed ? (
        <section className="space-y-2 card p-4 text-sm">
          <Row label="SHA-256 of the seed" value={sha256Hex(seed)} mono />
          <Row
            label="Matches the published hash"
            value={hashOk ? 'yes' : 'no'}
            tone={hashOk ? 'good' : 'bad'}
          />
          {computed ? (
            <>
              <Row label="Recomputed digit" value={String(computed.digit)} />
              <Row label="Colours" value={computed.colours.join(' + ')} />
              <Row label="Size" value={computed.size} />
              {serverResult !== null ? (
                <Row
                  label="Agrees with the published result"
                  value={computed.digit === serverResult ? 'yes' : 'no'}
                  tone={computed.digit === serverResult ? 'good' : 'bad'}
                />
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  mono,
  tone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: 'good' | 'bad';
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-ink-muted">{label}</span>
      <span
        className={`text-right ${mono ? 'break-all font-mono text-[10px]' : 'font-semibold'} ${
          tone === 'good' ? 'text-game-green' : tone === 'bad' ? 'text-game-red' : ''
        }`}
      >
        {value}
      </span>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<p className="px-4 py-4 text-sm text-ink-muted">Loading…</p>}>
      <Verifier />
    </Suspense>
  );
}
