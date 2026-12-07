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
 * The referral and reward activity rules, as supplied by the operator.
 *
 * Four of these describe behaviour the software does not currently implement — see the
 * notes against each. They are published as given because the operator sets the terms,
 * but a rule a player relies on and the system does not honour is a complaint waiting to
 * happen, so each gap is marked here rather than left to be discovered.
 */
const RULES_TITLE = 'Referral & Reward Activity Rules';

const RULES = [
  // NOT ENFORCED: MIN_WITHDRAW is 2,000, not 500. The withdraw screen refuses anything
  // below 2,000 and says so.
  'Withdrawal Eligibility: Once your cumulative reward amount reaches ₹500, you can submit a withdrawal request, subject to the applicable withdrawal terms.',
  // NOT ENFORCED: a spin is granted when an invited friend creates an account, not when
  // they deposit. See SPINS_PER_REFERRAL in wheel.service.ts.
  'Invite Friends & Earn Free Spins: Invite your friends to join Dubai Club 11 through your referral link. When your invited friend successfully makes a deposit, you will receive 1 free spin. Invite more friends to unlock additional free spins.',
  // NOT ENFORCED: there is no activity cycle and nothing is ever reset. Referral spins
  // and balances persist indefinitely.
  'Activity Duration: Each activity cycle lasts for 3 days. Once the activity period ends, all accumulated rewards will be reset, and a new activity cycle will begin.',
  // PARTLY ENFORCED: one free spin a day is real, but the reset is a rolling 24 hours
  // from the last free spin, not midnight. DAILY_RESET_MS in wheel.service.ts.
  'Daily Free Spin: Each eligible user can claim 1 free spin per day. The daily free spin limit resets at 24:00 (midnight).',
  // NOT ENFORCED as written: a wheel prize is credited the moment the wheel stops, with
  // no review step in between.
  'Bonus Crediting: Once your bonus application is reviewed and approved, the reward will be credited directly to your Dubai Club 11 wallet.',
  // NOT ENFORCED: there is no turnover tracking anywhere in the ledger.
  'Bonus Turnover Requirement: All bonus rewards are subject to a 1x turnover requirement before withdrawal.',
];

const RULES_NOTICE =
  'Dubai Club 11 reserves the right to interpret, modify, suspend, or terminate this ' +
  'promotional activity in accordance with its applicable terms and conditions. For any ' +
  'questions or assistance, please contact our customer support team or your assigned agent.';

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
          {RULES_TITLE}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center text-white/90"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="max-h-[48vh] space-y-3.5 overflow-y-auto px-5 py-5 text-[15px] leading-relaxed">
          {RULES.map((rule, index) => (
            <li key={rule} className="flex gap-2">
              <span className="font-bold text-brand">{index + 1}.</span>
              <span className="text-ink-muted">{rule}</span>
            </li>
          ))}
        </ol>

        <div className="border-t border-line px-5 pb-4 pt-4">
          <p className="mb-4 text-[12px] leading-relaxed text-ink-muted">{RULES_NOTICE}</p>
          <button type="button" onClick={onClose} className="btn-primary w-full py-3.5">
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
