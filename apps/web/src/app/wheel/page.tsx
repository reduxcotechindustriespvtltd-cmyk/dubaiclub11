'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, CircleHelp, ScrollText } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play } from '@/lib/feedback';
import { formatCoins, formatTime } from '@/lib/format';
import { useAuthSheet } from '@/components/auth-sheet';
import { WheelArt } from '@/components/wheel-art';
import { WinBurst } from '@/components/win-burst';

interface WheelState {
  segments: Array<{ coins: number; label: string }>;
  spinsAvailable: number;
  spinsEarned: number;
  spinsTaken: number;
  spinsPerReferral: number;
  averagePrize: number;
  fairness: { serverSeedHash: string; clientSeed: string; nextNonce: number };
  history: Array<{ id: string; segmentIndex: number; coins: string; at: string }>;
}

interface SpinResult {
  spinId: string;
  segmentIndex: number;
  coins: string;
  balance: string;
  spinsAvailable: number;
}

/** Whole turns added before landing, so the wheel reads as spun rather than nudged. */
const FLOURISH_TURNS = 5;

export default function WheelPage() {
  const router = useRouter();
  const { player, loading, setBalance } = useAuth();
  const { openLogin } = useAuthSheet();
  const [state, setState] = useState<WheelState | null>(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState<SpinResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState(await api<WheelState>('/wheel').catch(() => null));
  }, []);

  useEffect(() => {
    if (player) void load();
  }, [player, load]);

  useEffect(() => {
    if (!loading && !player) openLogin('/wheel', 'the invite wheel', 'area');
  }, [loading, player, openLogin]);

  async function spin() {
    if (!state || spinning || state.spinsAvailable < 1) return;
    setSpinning(true);
    setError(null);
    setWon(null);
    play('bet');

    try {
      const result = await api<SpinResult>('/wheel/spin', { method: 'POST' });

      // The server already decided; this only turns the wheel to where it landed.
      const slice = 360 / state.segments.length;
      const target = 360 * FLOURISH_TURNS - (result.segmentIndex * slice + slice / 2);
      setRotation((current) => current + (target - (current % 360)));

      setTimeout(() => {
        setSpinning(false);
        setWon(result);
        setBalance(result.balance);
        play(BigInt(result.coins) >= 1000n ? 'bigWin' : 'win');
        void load();
      }, 4100);
    } catch (cause) {
      setSpinning(false);
      setError(cause instanceof Error ? cause.message : 'Could not spin');
    }
  }

  const spins = state?.spinsAvailable ?? 0;

  return (
    <div
      className="bare min-h-dvh text-white"
      style={{ backgroundImage: 'linear-gradient(180deg, #e8574e 0%, #d8443c 55%, #b93a33 100%)' }}
    >
      <div className="flex items-center justify-between px-2 py-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="grid h-9 w-9 place-items-center"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <h1 className="text-lg font-bold">Invite Wheel</h1>
        <div className="flex">
          <Link href="/help/fairness" aria-label="How this is decided" className="grid h-9 w-9 place-items-center">
            <CircleHelp className="h-5 w-5" />
          </Link>
          <a href="#record" aria-label="Your spins" className="grid h-9 w-9 place-items-center">
            <ScrollText className="h-5 w-5" />
          </a>
        </div>
      </div>

      <div className="px-4 pb-10 pt-2 text-center">
        <p className="text-sm text-white/80">Spins available</p>
        <p className="text-5xl font-extrabold tabular drop-shadow">{spins}</p>
        <p className="mt-1 text-sm text-white/80">
          Every prize is coins, paid straight to your balance.
        </p>

        <div className="mt-6">
          <WheelArt
            segments={state?.segments ?? []}
            rotation={rotation}
            spinning={spinning}
            size={300}
          />
        </div>

        <button
          type="button"
          onClick={() => void spin()}
          disabled={spinning || spins < 1}
          className="btn mx-auto mt-7 w-full max-w-[20rem] bg-white py-4 text-[#c0392f] disabled:bg-white/50 disabled:text-[#c0392f]/60"
        >
          {spinning ? 'Spinning…' : spins > 0 ? `Spin (${spins} left)` : 'No spins left'}
        </button>

        <Link
          href="/promotion"
          className="btn mx-auto mt-3 w-full max-w-[20rem] border border-white/40 bg-white/10 py-3.5 text-white backdrop-blur"
        >
          Invite friends to get spins
        </Link>

        {error ? <p className="mt-3 text-sm font-semibold text-white">{error}</p> : null}

        {won ? (
          <p className="mt-4 text-lg font-extrabold drop-shadow">
            {BigInt(won.coins) > 0n ? `You won ${formatCoins(won.coins)} coins` : 'No prize that time'}
          </p>
        ) : null}

        <p className="mt-4 text-[13px] leading-snug text-white/75">
          One spin for every friend who joins with your code. A spin averages{' '}
          {formatCoins(String(state?.averagePrize ?? 0))} coins, and where it stops comes from your own
          seeds —{' '}
          <Link href="/profile/seeds" className="font-semibold underline">
            check it yourself
          </Link>
          .
        </p>
      </div>

      <section id="record" className="rounded-t-2xl bg-surface px-4 pb-10 pt-5 text-ink">
        <h2 className="mb-3 text-[17px] font-extrabold">Record</h2>
        {!state || state.history.length === 0 ? (
          <p className="rounded-xl bg-surface-raised p-4 text-sm text-ink-muted">
            Nothing yet. Your spins show up here with what each one paid.
          </p>
        ) : (
          <ul className="overflow-hidden rounded-xl bg-surface-raised">
            {state.history.map((spin) => (
              <li
                key={spin.id}
                className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-sm last:border-0"
              >
                <span className="text-ink-muted">{formatTime(spin.at)}</span>
                <span className="font-bold tabular text-brand">
                  +{formatCoins(spin.coins)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <WinBurst token={won && BigInt(won.coins) > 0n ? won.spinId : null} big />
    </div>
  );
}
