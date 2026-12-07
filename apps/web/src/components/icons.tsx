/**
 * The interface icon set.
 *
 * These come from lucide rather than being drawn here: a hand-rolled set drifts in
 * stroke weight and optical size between glyphs, which is exactly what makes an
 * interface look improvised. Only the brand mark below is ours.
 */
export {
  House as HomeIcon,
  Palette as ColourIcon,
  Target as MissionsIcon,
  Trophy as RanksIcon,
  Wallet as WalletIcon,
  User as ProfileIcon,
  IndianRupee as CoinIcon,
  Sun as SunIcon,
  Moon as MoonIcon,
  ShieldCheck as FairIcon,
  ChevronRight as ChevronIcon,
  Flame as HotIcon,
  Rocket as RocketIcon,
} from 'lucide-react';

/** The coin from the app icon, at interface scale. */
/**
 * The club's crest.
 *
 * A raster rather than drawn inline: the mark is a photographic-looking badge with
 * gradients and fine lettering that no hand-written SVG would reproduce honestly. It is
 * served at 128px for a mark drawn at 32 at most, so it stays sharp on a 4x screen, and
 * the file is 11 KB.
 */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/art/brand-mark.webp" alt="" aria-hidden className={className} />
  );
}

/**
 * The club's name, in the brand's two colours.
 *
 * Painted with background-clip, so the gradient follows the glyphs rather than sitting
 * in a box behind them. `text-transparent` only hides the fill once the gradient is
 * actually painted — a browser that cannot clip to text shows the solid colour instead
 * of nothing, which is why the fallback colour is set rather than left to chance.
 */
export function BrandName({ className = '' }: { className?: string }) {
  return (
    <span
      className={`bg-clip-text font-extrabold tracking-tight text-brand [-webkit-text-fill-color:transparent] ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(100deg, #9333ea 0%, #a855f7 38%, #e0a92e 78%, #f5c451 100%)',
      }}
    >
      Dubai Club 11
    </span>
  );
}
