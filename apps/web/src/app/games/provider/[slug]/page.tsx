'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft, Info, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatRupees } from '@/lib/format';

interface Launch {
  url: string;
  token: string;
  expiresAt: string;
}

interface CatalogueGame {
  slug: string;
  name: string;
  vendorCode: string | null;
  fairness: 'gamezone' | 'vendor';
  isMaintain: boolean;
}

/**
 * A supplier's game, in a frame.
 *
 * The supplier runs the game and decides its results on its own servers; we hold the
 * Rupees and move them when it asks. That difference is stated on the screen rather than
 * buried, because every other game here publishes a seed the player can check and this
 * one cannot.
 */
export default function ProviderGamePage() {
  const slug = useParams<{ slug: string }>().slug;
  const { player, refreshPlayer } = useAuth();
  const [game, setGame] = useState<CatalogueGame | null>(null);
  const [launch, setLaunch] = useState<Launch | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(async () => {
    setError(null);
    try {
      setLaunch(
        await api<Launch>(`/games/provider/${slug}/launch`, {
          method: 'POST',
          body: JSON.stringify({ returnUrl: `/games/provider/${slug}` }),
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open that game');
    }
  }, [slug]);

  useEffect(() => {
    void api<{ games: CatalogueGame[] }>('/content/catalogue')
      .then((payload) => setGame(payload.games.find((entry) => entry.slug === slug) ?? null))
      .catch(() => setGame(null));
  }, [slug]);

  useEffect(() => {
    void open();
  }, [open]);

  // The supplier moves Rupees through our wallet while the game is open, so the balance
  // in the header is refreshed as the player comes back to it.
  useEffect(() => {
    const onFocus = () => void refreshPlayer().catch(() => undefined);
    window.addEventListener('focus', onFocus);
    const timer = setInterval(onFocus, 15_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(timer);
    };
  }, [refreshPlayer]);

  return (
    <div className="px-4 py-4">
      <div className="mb-3 flex items-center gap-2">
        <Link href="/" aria-label="Back to the lobby" className="grid h-9 w-9 place-items-center">
          <ChevronLeft className="h-6 w-6" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-extrabold">{game?.name ?? slug}</h1>
          {game?.vendorCode ? (
            <p className="text-[11px] text-ink-muted">Supplied by {game.vendorCode}</p>
          ) : null}
        </div>
        {player ? (
          <span className="shrink-0 text-sm font-bold tabular text-brand">
            {formatRupees(player.balance)}
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="card p-5 text-center">
          <p className="text-sm font-semibold text-brand">{error}</p>
          <button
            type="button"
            onClick={() => void open()}
            className="btn-secondary mt-4 px-5 py-2.5"
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
        </div>
      ) : launch ? (
        <div className="overflow-hidden rounded-xl border border-line bg-black">
          <iframe
            src={launch.url}
            title={game?.name ?? slug}
            allow="autoplay; fullscreen"
            // The supplier's page is a third party: give it no access to this origin.
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            className="h-[70vh] w-full"
          />
        </div>
      ) : (
        <div className="skeleton h-[70vh] rounded-xl" />
      )}

      {game?.fairness === 'vendor' ? (
        <p className="mt-3 flex gap-2 rounded-xl bg-surface-raised p-3.5 text-[13px] leading-snug text-ink-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>
            {game.vendorCode ?? 'The supplier'} runs this game and decides its results on their own
            servers, so it cannot be checked with your Dubai Club 11 seeds. Your Rupees still move
            through the same ledger as everything else, and are still Rupees —{' '}
            <Link href="/help/fairness" className="font-semibold text-brand">
              how our own games prove their results
            </Link>
            .
          </span>
        </p>
      ) : null}
    </div>
  );
}
