'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatRupees, svgCoord } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameBoard } from '@/components/game-board';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { Outcome, Stat } from '@/components/ui';

const RISKS = ['LOW', 'MEDIUM', 'HIGH'] as const;
type Risk = (typeof RISKS)[number];

/**
 * Gold for a segment that pays, deep purple for one that does not.
 *
 * The empty colour has to be a real colour rather than a wash of white: on the pale
 * theme a translucent white segment is the same as the card behind it, and the wheel
 * stops looking like a wheel and starts looking like a star.
 */
const PAID = '#f5b301';
const EMPTY = '#3b0764';
const RIM = '#2e1065';

export default function FortunePage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('fortune');
  const [amount, setAmount] = useState<bigint>(100n);
  const [segments, setSegments] = useState(20);
  const [risk, setRisk] = useState<Risk>('MEDIUM');

  const table = rules?.tables[risk]?.[String(segments)] ?? [];
  const settled = result?.params as { segments?: number; risk?: string } | undefined;
  const current = settled?.segments === segments && settled?.risk === risk;
  const landed = current ? (result?.outcome.segment as number | undefined) : undefined;
  const multiplier = current ? (result?.outcome.multiplier as number | undefined) : undefined;

  const angle = useSpin(landed, segments, result?.betId);
  const distinct = [...new Set(table.filter((value) => value > 0))].sort((a, b) => b - a);

  return (
    <GameShell
      game="fortune"
      title="Fortune Wheel"
      subtitle="Choose how the wheel is cut, then spin it once."
    >
      <div className="space-y-4">
        <GameBoard game="fortune" className="grid place-items-center p-4">
          <div className="relative h-60 w-60">
            <svg viewBox="-110 -110 220 220" className="h-full w-full">
              <g
                style={{
                  transform: `rotate(${angle}deg)`,
                  transformOrigin: '0px 0px',
                  transition: 'transform 2.4s cubic-bezier(0.17, 0.84, 0.3, 1)',
                }}
              >
                {/* The disc itself, so a wheel of mostly empty segments still reads as
                    one solid object rather than a scatter of wedges. */}
                <circle r="100" fill={EMPTY} />

                {table.map((value, index) => {
                  const slice = (2 * Math.PI) / table.length;
                  const start = index * slice - Math.PI / 2;
                  const end = start + slice;
                  const r = 100;
                  if (value === 0) return null;
                  return (
                    <path
                      key={index}
                      d={`M 0 0 L ${svgCoord(r * Math.cos(start))} ${svgCoord(
                        r * Math.sin(start),
                      )} A ${r} ${r} 0 ${slice > Math.PI ? 1 : 0} 1 ${svgCoord(
                        r * Math.cos(end),
                      )} ${svgCoord(r * Math.sin(end))} Z`}
                      fill={PAID}
                      // The bigger the multiplier, the brighter the wedge, so the long
                      // shot on a high-risk wheel is visible before it is landed on.
                      fillOpacity={Math.min(1, 0.6 + value / 25)}
                    />
                  );
                })}

                {/* Spokes, drawn over the wedges so every segment has an edge. */}
                {table.map((_, index) => {
                  const angleAt = index * ((2 * Math.PI) / table.length) - Math.PI / 2;
                  return (
                    <line
                      key={`spoke-${index}`}
                      x1="0"
                      y1="0"
                      x2={svgCoord(100 * Math.cos(angleAt))}
                      y2={svgCoord(100 * Math.sin(angleAt))}
                      stroke="#ffffff"
                      strokeOpacity={table.length > 30 ? 0.18 : 0.3}
                      strokeWidth="0.9"
                    />
                  );
                })}
              </g>

              {/* The rim stays still while the wheel turns inside it. */}
              <circle r="100" fill="none" stroke={RIM} strokeWidth="5" />
              <circle r="103" fill="none" stroke={PAID} strokeWidth="2" strokeOpacity="0.8" />
              <circle r="22" fill="#2e1065" stroke={PAID} strokeWidth="3" />
              <text
                y="6"
                textAnchor="middle"
                fontSize="16"
                fontWeight="800"
                fill="#fff"
                fontFamily="system-ui, sans-serif"
              >
                {multiplier === undefined ? '—' : `${multiplier}×`}
              </text>
            </svg>
            {/* The pointer the wheel settles under. */}
            <div
              aria-hidden
              className="absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 border-x-[9px] border-t-[16px] border-x-transparent border-t-white"
            />
          </div>
        </GameBoard>

        <div className="segmented">
          {RISKS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRisk(value)}
              className={`segment capitalize ${risk === value ? 'segment-on' : ''}`}
            >
              {value.toLowerCase()}
            </button>
          ))}
        </div>

        <div className="segmented">
          {(rules?.segmentCounts ?? [10, 20, 30, 40, 50]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSegments(value)}
              className={`segment ${segments === value ? 'segment-on' : ''}`}
            >
              {value}
            </button>
          ))}
        </div>

        <div className="card p-3">
          <p className="label-muted">What this wheel pays</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {distinct.map((value) => (
              <span
                key={value}
                className="rounded-md bg-surface-sunken px-2 py-1 text-xs font-bold tabular"
              >
                {value}× ×{table.filter((entry) => entry === value).length}
              </span>
            ))}
            <span className="rounded-md bg-surface-sunken px-2 py-1 text-xs font-bold tabular text-ink-muted">
              0× ×{table.filter((entry) => entry === 0).length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Segments" value={segments} />
          <Stat label="Best on this wheel" value={`${Math.max(0, ...table).toFixed(2)}×`} />
        </div>

        {rules ? (
          <BetAmount
            amount={amount}
            onChange={setAmount}
            balance={player?.balance ?? '0'}
            minBet={rules.minBet}
            maxBet={rules.maxBet}
          />
        ) : (
          <BetPanelSkeleton error={rulesError} onRetry={() => void retryRules()} />
        )}

        <ActionButton
          busy={busy}
          onClick={() => void play({ amount: amount.toString(), segments, risk })}
          className="btn-primary w-full py-4"
        >
          Spin {formatRupees(amount)}
        </ActionButton>

        {landed !== undefined && multiplier !== undefined ? (
          <Outcome tone={multiplier >= 1 ? 'win' : multiplier > 0 ? 'neutral' : 'loss'}>
            {multiplier > 0
              ? `Landed on ${multiplier}× — ${formatRupees(result?.payout ?? '0')} Rupees`
              : 'Landed on an empty segment'}
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}

/**
 * Turns the landed segment into an angle to rotate to.
 *
 * The wheel only ever turns forwards: each spin adds four full turns on top of whatever
 * it has already done, so the same segment twice in a row still looks like a spin.
 */
function useSpin(segment: number | undefined, segments: number, betId: string | undefined) {
  const [angle, setAngle] = useState(0);
  const last = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (segment === undefined || betId === undefined || betId === last.current) return;
    last.current = betId;
    const slice = 360 / segments;
    // Bring the middle of the landed segment under the pointer at the top.
    const target = 360 - (segment * slice + slice / 2);
    setAngle((current) => current + 4 * 360 + ((target - (current % 360)) % 360));
  }, [segment, segments, betId]);

  return angle;
}
