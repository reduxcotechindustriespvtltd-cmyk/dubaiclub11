'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, CircleHelp, ScrollText, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { play, playSpin } from '@/lib/feedback';
import { formatRupees, formatTime } from '@/lib/format';
import { useAuthSheet } from '@/components/auth-sheet';
import { WheelArt } from '@/components/wheel-art';
import { WinBurst } from '@/components/win-burst';

/** What the wheel pays, which anybody may see — it is what the wheel advertises. */
interface WheelPrizes {
  segments: Array<{ Rupees: number; label: string }>;
  averagePrize: number;
}

interface WheelState {
  segments: Array<{ Rupees: number; label: string }>;
  spinsAvailable: number;
  spinsEarned: number;
  spinsTaken: number;
  spinsPerReferral: number;
  spinsFromReferrals: number;
  /** The free spin everybody gets, and when the next one unlocks. */
  dailySpin: { available: boolean; readyAt: string | null; resetHours: number };
  averagePrize: number;
  fairness: { serverSeedHash: string; clientSeed: string; nextNonce: number };
  history: Array<{ id: string; segmentIndex: number; Rupees: string; at: string }>;
}

interface SpinResult {
  spinId: string;
  segmentIndex: number;
  Rupees: string;
  balance: string;
  spinsAvailable: number;
}

/** Whole turns added before landing, so the wheel reads as spun rather than nudged. */
const FLOURISH_TURNS = 5;

/** "In 3h 20m", for a free spin that has not come back yet. */
function untilReady(readyAt: string): string {
  const minutes = Math.max(0, Math.round((new Date(readyAt).getTime() - Date.now()) / 60_000));
  if (minutes <= 0) return 'Ready now';
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `In ${hours}h ${minutes % 60}m` : `In ${minutes}m`;
}

export default function WheelPage() {
  const router = useRouter();
  const { player, loading, setBalance } = useAuth();
  const { openLogin } = useAuthSheet();
  const [prizes, setPrizes] = useState<WheelPrizes | null>(null);
  const [state, setState] = useState<WheelState | null>(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState<SpinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const load = useCallback(async () => {
    setState(await api<WheelState>('/wheel').catch(() => null));
  }, []);

  // The prizes load for everyone; the spins and the record need an account.
  useEffect(() => {
    void api<WheelPrizes>('/content/wheel')
      .then(setPrizes)
      .catch(() => setPrizes(null));
  }, []);

  useEffect(() => {
    if (player) void load();
    // Keyed on the player's id, not the player object: the object is replaced whenever
    // the balance changes, and depending on it would reload on every coin that moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, load]);

  useEffect(() => {
    if (!loading && !player) openLogin('/wheel', 'the invite wheel', 'area');
  }, [loading, player, openLogin]);

  async function spin() {
    if (!player) {
      openLogin('/wheel', 'the invite wheel', 'area');
      return;
    }
    if (!state || spinning) return;
    if (state.spinsAvailable < 1) {
      setError(
        state.dailySpin.readyAt
          ? `No spins left. Your free spin is back ${untilReady(state.dailySpin.readyAt).toLowerCase()}, or invite a friend for another.`
          : 'No spins left. Invite a friend and you get another one when they join.',
      );
      return;
    }

    setSpinning(true);
    setError(null);
    setWon(null);
    playSpin();

    try {
      const result = await api<SpinResult>('/wheel/spin', { method: 'POST' });

      // The server already decided; this only turns the wheel to where it landed.
      const slice = 360 / segments.length;
      const target = 360 * FLOURISH_TURNS - (result.segmentIndex * slice + slice / 2);
      setRotation((current) => current + (target - (current % 360)));

      setTimeout(() => {
        setSpinning(false);
        setWon(result);
        setBalance(result.balance);
        play(BigInt(result.Rupees) >= 1000n ? 'bigWin' : 'win');
        void load();
      }, 4100);
    } catch (cause) {
      setSpinning(false);
      setError(cause instanceof Error ? cause.message : 'Could not spin');
    }
  }

  const spins = state?.spinsAvailable ?? 0;
  // A signed-in player's wheel and the published one are the same wheel; prefer
  // whichever has arrived so the face is never blank while the other loads.
  const segments = state?.segments ?? prizes?.segments ?? [];
  const averagePrize = state?.averagePrize ?? prizes?.averagePrize ?? 0;

  return (
    <div
      className="bare min-h-dvh text-white"
      style={{
        backgroundImage: 'linear-gradient(180deg, #a855f7 0%, #7e22ce 52%, #581c87 100%)',
      }}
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
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            aria-label="Rules"
            className="grid h-9 w-9 place-items-center"
          >
            <CircleHelp className="h-5 w-5" />
          </button>
          <a href="#record" aria-label="Your spins" className="grid h-9 w-9 place-items-center">
            <ScrollText className="h-5 w-5" />
          </a>
        </div>
      </div>

      <div className="px-4 pb-10 pt-2 text-center">
        <p className="text-sm text-white/80">Spins available</p>
        <p className="text-5xl font-extrabold tabular drop-shadow">{spins}</p>
        <p className="mt-1 text-sm text-white/80">
          Every prize is Rupees, paid straight to your balance.
        </p>

        {/* Where those spins come from. Two entitlements, counted apart on the server,
            so they are named apart here rather than summed into one unexplained figure. */}
        {state ? (
          <div className="mx-auto mt-4 grid max-w-[20rem] grid-cols-2 gap-2.5 text-left">
            <div className="rounded-xl bg-white/15 px-3 py-2.5 backdrop-blur">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">
                Free daily
              </p>
              <p className="mt-0.5 text-[13px] font-bold">
                {state.dailySpin.available
                  ? 'Ready now'
                  : state.dailySpin.readyAt
                    ? untilReady(state.dailySpin.readyAt)
                    : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-white/70">
                1 spin every {state.dailySpin.resetHours}h
              </p>
            </div>
            <div className="rounded-xl bg-white/15 px-3 py-2.5 backdrop-blur">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">
                From invites
              </p>
              <p className="mt-0.5 text-[13px] font-bold">
                {state.spinsFromReferrals} spin{state.spinsFromReferrals === 1 ? '' : 's'}
              </p>
              <p className="mt-0.5 text-[11px] text-white/70">
                {state.spinsPerReferral} per friend who joins
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-6">
          <WheelArt
            segments={segments}
            rotation={rotation}
            spinning={spinning}
            spinsAvailable={spins}
            onSpin={() => void spin()}
            size={300}
          />
        </div>

        <button
          type="button"
          onClick={() => void spin()}
          disabled={spinning || (Boolean(player) && spins < 1)}
          className="btn mx-auto mt-7 w-full max-w-[20rem] bg-white py-4 text-[#7e22ce] disabled:bg-white/50 disabled:text-[#7e22ce]/60"
        >
          {spinning
            ? 'Spinning…'
            : !player
              ? 'Log in to spin'
              : spins > 0
                ? `Spin (${spins} left)`
                : 'No spins left'}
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
            {BigInt(won.Rupees) > 0n
              ? `You won ${formatRupees(won.Rupees)} Rupees`
              : 'No prize that time'}
          </p>
        ) : null}

        <p className="mt-4 text-[13px] leading-snug text-white/75">
          One spin for every friend who joins with your code. A spin averages{' '}
          {formatRupees(String(averagePrize))} Rupees, and where it stops comes from your own seeds
          —{' '}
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
                <span className="font-bold tabular text-brand">+{formatRupees(spin.Rupees)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <WinBurst token={won && BigInt(won.Rupees) > 0n ? won.spinId : null} big />
      {rulesOpen ? <Rules onClose={() => setRulesOpen(false)} /> : null}
    </div>
  );
}

/**
 * What the wheel actually does, in the order a player asks it.
 *
 * Every line here is a rule this platform really enforces. The screen this is modelled
 * on talks about deposits, withdrawals and a cumulative amount to cash out; none of that
 * exists here, and writing it down anyway would be a promise the ledger cannot keep.
 */
const RULES = [
  'Every friend who creates an account with your invite code gives you one spin. There is no other way to get one, and no way to buy one.',
  'Where the wheel stops is decided by the same published algorithm as every other game here, from your own seed pair. Rotate your seeds on the fairness screen and you can recompute any spin yourself.',
  'The prize is Rupees, credited to your balance the moment the wheel stops. Nothing is held back and there is nothing to claim afterwards.',
  'Spins do not expire and are not reset. A spin you have earned stays until you take it.',
];

function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center px-5"
      role="dialog"
      aria-modal
      aria-label="Rules"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
      />

      <div className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-surface-raised text-ink shadow-2xl">
        <div
          className="relative py-3.5 text-center text-lg font-bold text-white"
          style={{
            backgroundImage:
              'linear-gradient(100deg, rgb(var(--brand-from)), rgb(var(--brand-to)))',
          }}
        >
          Rules
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center text-white/90"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="max-h-[52vh] space-y-4 overflow-y-auto px-5 py-5 text-[15px] leading-relaxed">
          {RULES.map((rule, index) => (
            <li key={rule} className="flex gap-2">
              <span className="font-bold text-brand">{index + 1}.</span>
              <span className="text-ink-muted">{rule}</span>
            </li>
          ))}
        </ol>

        <div className="border-t border-line p-4">
          <button type="button" onClick={onClose} className="btn-primary w-full py-3.5">
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
