'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Gift,
  Mail,
  Megaphone,
  Star,
  Ticket,
  Trophy,
} from 'lucide-react';
import { COIN_NOTICE } from '@gamezone/shared';
import { api } from '@/lib/api';
import { assetUrl } from '@/lib/config';
import { useAuth } from '@/lib/auth-context';
import { formatRupees } from '@/lib/format';
import { GameCover } from '@/components/game-cover';
import { useAuthSheet } from '@/components/auth-sheet';
import { useFundsSheet } from '@/components/funds-sheet';
import { BannerCarousel, type Banner } from '@/components/banner-carousel';
import { DepositRaised } from '@/components/deposit-raised';
import { TaglineMarquee } from '@/components/tagline-marquee';
import { RechargeNudge } from '@/components/recharge-nudge';
import { SectionSkeleton, Skeleton } from '@/components/skeleton';

interface CatalogEntry {
  slug: string;
  name: string;
  category: string;
  section: string;
  vendorCode: string | null;
  imgUrl: string | null;
  href: string | null;
  popular: boolean;
  isMaintain: boolean;
  fairness: 'gamezone' | 'vendor';
}

interface Catalogue {
  games: CatalogEntry[];
  popular: CatalogEntry[];
  sections: Record<string, CatalogEntry[]>;
}

interface Announcement {
  id: string;
  title: string;
  body: string;
}

interface LeaderRow {
  rank: number;
  username: string;
  displayName: string | null;
  RupeesWon: string;
}

/** What each section is called on screen; an unknown one shows its own name. */
const SECTION_LABEL: Record<string, string> = {
  lottery: 'Colour prediction',
  crash: 'Crash',
  originals: 'Originals',
  slot: 'Slots',
  video: 'Live',
  table: 'Table',
  chess: 'Card',
  fish: 'Fishing',
  sport: 'Sports',
};

const SECTION_BLURB: Record<string, string> = {
  lottery: 'Every round publishes its hash before betting opens, and its seed afterwards.',
  crash: 'One published hash chain fixes every round before the first one is played.',
  originals: 'Your own client seed, a hashed server seed and a nonce decide every result.',
  slot: 'The reels are drawn from your seeds, and the paytable is published in full.',
  table: 'A wheel and a shoe, dealt from your seeds — every spin and deal can be rechecked.',
  chess: 'Cards dealt from a deck your own seeds shuffled, before the hand was dealt.',
};

/** The order sections appear in. Anything unlisted follows, alphabetically. */
const SECTION_ORDER = [
  'lottery',
  'crash',
  'originals',
  'slot',
  'table',
  'chess',
  'video',
  'fish',
  'sport',
];

export default function LobbyPage() {
  const { player, loading } = useAuth();
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  // null while the board is still loading, so an empty list can say "nobody yet"
  // without saying it before anyone has looked.
  const [leaders, setLeaders] = useState<LeaderRow[] | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [category, setCategory] = useState('all');

  useEffect(() => {
    void api<Catalogue>('/content/catalogue')
      .then(setCatalogue)
      .catch(() => setCatalogue({ games: [], popular: [], sections: {} }));
    void api<Announcement[]>('/content/announcements')
      .then(setAnnouncements)
      .catch(() => setAnnouncements([]));
    void api<LeaderRow[]>('/leaderboard/daily?take=10')
      .then(setLeaders)
      .catch(() => setLeaders([]));
    void api<Banner[]>('/content/banners')
      .then(setBanners)
      .catch(() => setBanners([]));
  }, []);

  const signedIn = Boolean(player);
  const sections = Object.keys(catalogue?.sections ?? {}).sort(
    (a, b) =>
      (SECTION_ORDER.indexOf(a) + 1 || 99) - (SECTION_ORDER.indexOf(b) + 1 || 99) ||
      a.localeCompare(b),
  );
  const shown = sections.filter((section) => category === 'all' || section === category);

  return (
    <div className="space-y-4 bg-surface pb-4">
      <Suspense fallback={null}>
        <GateHandoff signedIn={signedIn} loading={loading} />
      </Suspense>

      {/* Shown when a player arrives here straight from submitting a payment. It
          takes precedence over the recharge nudge below by sitting on top of it:
          somebody who has just paid should not be asked to top up. */}
      <DepositRaised />

      {/* Only on the lobby: this is the screen a player lands on, and a prompt that
          followed them onto every other one would be an interruption rather than a nudge. */}
      <RechargeNudge />

      <TaglineMarquee />
      <AnnouncementBar announcement={announcements[0]} />
      <BannerCarousel banners={banners} />
      {/* {player ? <WalletStrip balance={player.balance} /> : null} */}
      <QuickTiles />
      <CategoryStrip sections={sections} active={category} onChange={setCategory} />

      {/* Until the catalogue lands the lobby shows its own shape rather than a blank
          stretch that fills in and pushes everything down. */}
      {catalogue === null ? (
        <>
          <SectionSkeleton tiles={2} />
          <SectionSkeleton />
          <SectionSkeleton />
        </>
      ) : (
        <>
          {category === 'all' && catalogue.popular.length > 0 ? (
            <Recommended games={catalogue.popular} signedIn={signedIn} />
          ) : null}

          {shown.map((section) => (
            <GameSection
              key={section}
              title={SECTION_LABEL[section] ?? section}
              blurb={SECTION_BLURB[section]}
              games={catalogue.sections[section] ?? []}
              signedIn={signedIn}
            />
          ))}
        </>
      )}

      <Winners leaders={leaders} />
      <Podium leaders={leaders} />
      <Blurb />
    </div>
  );
}

/**
 * A player sent here by the guard on a game route arrives with the game in `?login=`.
 * Ask for the sign-in straight away, then drop the parameter so a refresh does not
 * raise the sheet a second time.
 */
function GateHandoff({ signedIn, loading }: { signedIn: boolean; loading: boolean }) {
  const requested = useSearchParams().get('login');
  const { openLogin } = useAuthSheet();
  const router = useRouter();

  useEffect(() => {
    if (loading || !requested) return;
    if (!signedIn) openLogin(requested.startsWith('/') ? requested : undefined);
    router.replace('/');
  }, [loading, signedIn, requested, openLogin, router]);

  return null;
}

function AnnouncementBar({ announcement }: { announcement?: Announcement }) {
  const { player } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!player) {
      setUnread(0);
      return;
    }
    void api<{ count: number }>('/notifications/unread-count')
      .then((result) => setUnread(result.count))
      .catch(() => setUnread(0));
  }, [player]);

  return (
    <div className="flex items-center gap-3 bg-surface-raised px-4 py-2.5 text-sm">
      <Megaphone className="h-5 w-5 shrink-0 text-ink-muted" />
      {/* The line is clipped to one, so the fallback has to be short enough to read
          whole on a phone. The old one was neither short nor true: it ran past the
          edge at "a signup bonus, a ...", said "a Deposit Money" — a rename that went
          through a sentence it should not have — and opened with "Rupees are free
          here", which stopped being so the day this site started taking payments.

          Two lines rather than one, because the useful thing to say differs: somebody
          signed out has not got an account yet, and somebody signed in has a reward
          sitting there. Neither names an amount, since both are set in the admin
          panel and a figure hard-coded here would be wrong the first time one moves. */}
      <p className="min-w-0 flex-1 truncate text-ink-muted">
        {announcement
          ? `${announcement.title} — ${announcement.body}`
          : player
            ? 'Collect your free reward every day · cashback on every deposit'
            : 'Sign up free, claim your welcome bonus, and play in a minute'}
      </p>
      <Link href="/notifications" aria-label="Notifications" className="relative shrink-0">
        <Mail className="h-5 w-5 text-ink-muted" />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-surface-raised" />
        ) : null}
      </Link>
    </div>
  );
}

/** Shown when no banner has been uploaded: our own promotion, in words we can stand behind. */
/** The balance and the two routes to more Rupees, for somebody already signed in. */
// function WalletStrip({ balance }: { balance: string }) {
//   return (
//     <section className="mx-4 flex items-center gap-2.5 rounded-xl bg-surface-raised p-4">
//       <div className="min-w-0 flex-1">
//         <p className="label-muted">Wallet balance</p>
//         <p className="truncate text-2xl font-extrabold tabular">{formatRupees(balance)}</p>
//       </div>
//       <Link href="/wallet" className="btn-secondary shrink-0 px-4 py-2.5 text-sm">
//         Free Rupees
//       </Link>
//       <Link href="/wheel" className="btn-primary shrink-0 px-4 py-2.5 text-sm">
//         Spin
//       </Link>
//     </section>
//   );
// }

/**
 * The brand line.
 *
 * Gold on a pale ground has to be darkened so far to stay readable that it stops
 * looking like gold and starts looking like brown. On deep purple it can keep its own
 * colour and still clear the contrast it needs at this size, which is why the strip is
 * purple rather than lilac.
 */
function HouseBanner({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="px-4">
      <Link
        href={signedIn ? '/wallet' : '/register'}
        className="relative block overflow-hidden rounded-xl p-5 text-white"
        style={{
          backgroundImage:
            'linear-gradient(110deg, rgb(var(--brand-from)), rgb(var(--brand-to)) 58%, rgb(var(--gold)))',
        }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/80">
          Free to play
        </p>
        <p className="mt-1 text-2xl font-extrabold leading-tight drop-shadow">
          1,000 Rupees to start
        </p>
        <p className="mt-1 text-sm text-white/90">
          Then 200 more every day, plus missions and referrals.
        </p>
        <span className="mt-3 inline-block rounded-full bg-white px-4 py-2 text-sm font-bold text-brand">
          {signedIn ? 'Collect your Rupees' : 'Create an account'}
        </span>
        <Gift aria-hidden className="absolute -right-3 -top-3 h-28 w-28 text-white/15" />
      </Link>
    </div>
  );
}

/**
 * The two shortcuts above the game sections, as supplied artwork.
 *
 * The label is painted into each image, so the anchor carries the name in `aria-label`
 * and the `alt` is empty: a screen reader that read both would say it twice. The art has
 * its dark surround stripped to transparency, which is why no background is set here —
 * the lobby shows through the rounded ends rather than a box appearing behind them.
 */
function QuickTiles() {
  return (
    <div className="grid grid-cols-2 items-center gap-3 px-4">
      <QuickTile href="/wheel" label="Spin and Reward" art="/art/spin-reward-button.webp" />
      <QuickTile href="/missions" label="Missions" art="/art/missions-button.webp" />
    </div>
  );
}

function QuickTile({ href, label, art }: { href: string; label: string; art: string }) {
  return (
    <Link href={href} aria-label={label} className="block transition-transform active:scale-[0.98]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art} alt="" className="h-auto w-full" />
    </Link>
  );
}

function CategoryStrip({
  sections,
  active,
  onChange,
}: {
  sections: string[];
  active: string;
  onChange: (key: string) => void;
}) {
  const tabs = [{ key: 'all', label: 'Lobby' }].concat(
    sections.map((key) => ({ key, label: SECTION_LABEL[key] ?? key })),
  );

  return (
    <div className="rail bg-surface-raised px-4 py-3">
      {tabs.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => onChange(item.key)}
          className={`shrink-0 rounded-lg px-4 py-2.5 text-[15px] font-bold transition-colors ${
            active === item.key
              ? 'bg-surface text-brand shadow-[0_1px_4px_rgba(16,24,40,0.12)]'
              : 'text-ink-muted'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function SectionBar({
  icon,
  title,
  blurb,
}: {
  icon: React.ReactNode;
  title: string;
  blurb?: string;
}) {
  return (
    <div className="mb-3 flex items-start gap-2.5 px-4">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <h2 className="text-[17px] font-extrabold">{title}</h2>
        {blurb ? <p className="text-[13px] leading-snug text-ink-muted">{blurb}</p> : null}
      </div>
    </div>
  );
}

function Recommended({ games, signedIn }: { games: CatalogEntry[]; signedIn: boolean }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between px-4">
        <h2 className="flex items-center gap-2 text-[17px] font-extrabold">
          <Star className="h-6 w-6 fill-[#f5b301] text-[#f5b301]" />
          Recommended games
        </h2>
        <div className="flex gap-1.5">
          <span className="grid h-8 w-8 place-items-center rounded-md border border-line text-ink-muted">
            <ChevronLeft className="h-4 w-4" />
          </span>
          <span className="grid h-8 w-8 place-items-center rounded-md border border-line text-ink-muted">
            <ChevronRight className="h-4 w-4" />
          </span>
        </div>
      </div>
      <div className="rail px-4">
        {games.map((game) => (
          <div key={game.slug} className="w-[46%] shrink-0">
            <GameTile game={game} signedIn={signedIn} />
          </div>
        ))}
      </div>
    </section>
  );
}

function GameSection({
  title,
  blurb,
  games,
  signedIn,
}: {
  title: string;
  blurb?: string;
  games: CatalogEntry[];
  signedIn: boolean;
}) {
  if (games.length === 0) return null;

  return (
    <section>
      <SectionBar icon={<Ticket className="h-7 w-7 text-brand" />} title={title} blurb={blurb} />
      <ul className="grid grid-cols-2 gap-3 px-4">
        {games.map((game) => (
          <li key={game.slug}>
            <GameTile game={game} signedIn={signedIn} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One game in the lobby: the artwork, and its name under the box.
 *
 * Nothing is written over the picture. The art each game ships with carries its own
 * title, and a label laid on top of that is the same words twice over a scene that was
 * composed without room for them. The name below is ours — the catalogue's — so a game
 * whose artwork says something else is still findable by the name we call it.
 */
function GameTile({ game, signedIn }: { game: CatalogEntry; signedIn: boolean }) {
  const playable = Boolean(game.href) && !game.isMaintain;
  const tile = (
    <div>
      <GameCover
        game={game.slug}
        // Artwork the admin set wins over the bundled picture and the drawn cover.
        image={assetUrl(game.imgUrl)}
        className="aspect-square rounded-xl transition-transform active:scale-[0.98]"
      />
      <p className="mt-1.5 truncate text-center text-[13px] font-semibold leading-tight">
        {game.name}
      </p>
      {/* The one thing a player still has to be told, since they cannot see it in a
          picture: that tapping this will not open anything. */}
      {game.isMaintain ? (
        <p className="truncate text-center text-[11px] leading-tight text-ink-muted">
          Unavailable right now
        </p>
      ) : null}
    </div>
  );

  if (!playable) return tile;
  return (
    <GameLink href={game.href as string} label={game.name} signedIn={signedIn}>
      {tile}
    </GameLink>
  );
}

/**
 * A game opens for a signed-in player who can afford a round, and raises a sheet over
 * the lobby for anyone else — a missing sign-in, or a wallet too empty to stake. Both
 * are answered where the player already is, rather than by navigating them somewhere
 * else and explaining afterwards.
 */
function GameLink({
  href,
  label,
  signedIn,
  children,
}: {
  href: string;
  label: string;
  signedIn: boolean;
  children: React.ReactNode;
}) {
  const { openLogin } = useAuthSheet();
  const { canPlay } = useFundsSheet();
  const router = useRouter();

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        if (!signedIn) {
          openLogin(href, label);
          return;
        }
        // Raises the funds sheet itself when the answer is no.
        if (!canPlay(label)) return;
        router.push(href);
      }}
      className="block w-full text-left"
    >
      {children}
    </button>
  );
}

/** Real wins from the daily leaderboard. An empty board says so rather than inventing rows. */
function Winners({ leaders }: { leaders: LeaderRow[] | null }) {
  return (
    <section>
      <SectionBar icon={<Trophy className="h-7 w-7 text-brand" />} title="Winning information" />
      <div className="mx-4 overflow-hidden rounded-xl bg-surface-raised">
        <div className="grid grid-cols-[1fr_1fr_auto] gap-3 border-b border-line px-4 py-3 text-sm font-bold">
          <span>Player</span>
          <span>Window</span>
          <span className="text-right">Rupees won</span>
        </div>
        {leaders === null ? (
          <div className="space-y-2 p-3" aria-busy>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-7 w-full rounded-lg" />
            ))}
          </div>
        ) : leaders.length === 0 ? (
          <p className="px-4 py-5 text-center text-sm text-ink-muted">
            No wins recorded yet today.
          </p>
        ) : (
          leaders.slice(0, 8).map((row) => (
            <div
              key={row.username}
              className="grid grid-cols-[1fr_1fr_auto] gap-3 border-b border-line px-4 py-3 text-sm last:border-0"
            >
              <span className="min-w-0 truncate text-ink-muted">
                {row.displayName ?? row.username}
              </span>
              <span className="text-ink-muted">Today</span>
              <span className="text-right font-bold tabular text-brand">
                {formatRupees(row.RupeesWon)}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function Podium({ leaders }: { leaders: LeaderRow[] | null }) {
  if (leaders === null || leaders.length === 0) return null;

  const [first, second, third] = leaders;
  const steps = [
    { row: second, place: 2, height: 'h-20', tint: 'from-[#f9a826]/25' },
    { row: first, place: 1, height: 'h-28', tint: 'from-brand/25' },
    { row: third, place: 3, height: 'h-16', tint: 'from-[#f7c873]/25' },
  ].filter((step) => step.row);

  return (
    <section>
      <SectionBar icon={<Trophy className="h-7 w-7 text-brand" />} title="Today's top players" />
      <div className="mx-4 rounded-xl bg-surface-raised p-4">
        <div className="flex items-end gap-2">
          {steps.map((step) => (
            <div key={step.place} className="min-w-0 flex-1 text-center">
              <span className="mx-auto mb-1.5 grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-lg font-extrabold text-brand">
                {(step.row?.displayName ?? step.row?.username ?? '?').slice(0, 1).toUpperCase()}
              </span>
              <div
                className={`rounded-t-xl bg-gradient-to-b ${step.tint} to-transparent px-2 pt-2 ${step.height}`}
              >
                <p className="text-2xl font-extrabold text-brand">{step.place}</p>
                <p className="truncate px-1 text-[11px] font-semibold">
                  {step.row?.displayName ?? step.row?.username}
                </p>
                <p className="truncate text-[11px] font-bold tabular text-brand">
                  {formatRupees(step.row?.RupeesWon ?? '0')}
                </p>
              </div>
            </div>
          ))}
        </div>

        <ul className="mt-2">
          {leaders.slice(3, 10).map((row) => (
            <li
              key={row.username}
              className="flex items-center gap-3 border-t border-line py-2.5 text-sm"
            >
              <span className="w-5 text-ink-muted">{row.rank}</span>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-sunken text-xs font-bold">
                {(row.displayName ?? row.username).slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate">{row.displayName ?? row.username}</span>
              <span className="font-bold tabular text-brand">{formatRupees(row.RupeesWon)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Blurb() {
  return (
    <section className="mx-4 rounded-xl bg-surface-raised p-4 text-[13px] leading-relaxed text-ink-muted">
      <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full border-2 border-brand text-sm font-extrabold text-brand">
        +18
      </span>
      <ul className="space-y-2">
        <li>
          Dubai Club 11 runs colour prediction, a crash game and five originals. Every result comes
          from a published algorithm you can recompute yourself on the verification page.
        </li>
        {/* <li>{COIN_NOTICE}</li> */}
        <li className="font-semibold text-brand">
          You must be 18 or older to play. Play for fun, not as a way to earn.
        </li>
      </ul>
    </section>
  );
}
