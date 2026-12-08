'use client';

import { useCallback, useState } from 'react';
import { plinkoTable, type PlinkoRisk } from '@gamezone/game-math';
import { useAuth } from '@/lib/auth-context';
import { useOriginals } from '@/lib/use-originals';
import { formatRupees } from '@/lib/format';
import { BetAmount } from '@/components/bet-amount';
import { GameShell } from '@/components/game-shell';
import { BetPanelSkeleton } from '@/components/skeleton';
import { ActionButton } from '@/components/spinner';
import { WinBurst } from '@/components/win-burst';
import { PlinkoBoard } from '@/components/plinko-board';
import { Outcome } from '@/components/ui';

const RISKS: PlinkoRisk[] = ['LOW', 'MEDIUM', 'HIGH'];

export default function PlinkoPage() {
  const { player } = useAuth();
  const { rules, result, error, rulesError, retryRules, busy, play, celebrate } =
    useOriginals('plinko');
  const [amount, setAmount] = useState<bigint>(100n);
  const [rows, setRows] = useState(12);
  const [risk, setRisk] = useState<PlinkoRisk>('MEDIUM');
  // The outcome is only announced once the ball has finished falling.
  const [landed, setLanded] = useState(false);

  const table = plinkoTable(rows, risk);
  const path = (result?.outcome.path as boolean[] | undefined) ?? null;

  const drop = useCallback(async () => {
    setLanded(false);
    await play({ amount: amount.toString(), rows, risk });
  }, [amount, rows, risk, play]);

  return (
    <GameShell game="plinko" title="Plinko" subtitle="Drop a ball and see where it lands.">
      <div className="space-y-4">
        <PlinkoBoard
          rows={rows}
          table={table}
          path={path}
          betId={result?.betId ?? null}
          onLanded={() => setLanded(true)}
        />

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

        <label className="card block p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-ink-muted">Rows</span>
            <span className="tabular font-semibold">{rows}</span>
          </div>
          <input
            type="range"
            min={8}
            max={16}
            value={rows}
            onChange={(event) => setRows(Number(event.target.value))}
            className="mt-2 w-full accent-game-violet"
          />
        </label>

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

        <ActionButton busy={busy} onClick={() => void drop()} className="btn-primary w-full py-4">
          Drop {formatRupees(amount)}
        </ActionButton>

        {result && landed ? (
          <Outcome tone={Number(result.payout) >= Number(result.amount) ? 'win' : 'neutral'}>
            Landed on {result.multiplier}× — {formatRupees(result.payout)} Rupees
          </Outcome>
        ) : null}
        {error ? <p className="text-sm font-semibold text-game-red">{error}</p> : null}
        <WinBurst token={celebrate?.token ?? null} big={celebrate?.big} />
      </div>
    </GameShell>
  );
}
