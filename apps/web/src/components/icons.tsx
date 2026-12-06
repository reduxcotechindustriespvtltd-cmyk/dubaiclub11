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
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden className={className}>
      <circle cx="16" cy="16" r="15" fill="#9333ea" />
      <circle cx="16" cy="16" r="15" fill="none" stroke="#0b0e14" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle
        cx="16"
        cy="16"
        r="10"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="47 16"
        transform="rotate(-45 16 16)"
      />
      <text
        x="16"
        y="20.4"
        textAnchor="middle"
        fontSize="12.5"
        fontWeight="800"
        fill="#fff"
        fontFamily="system-ui, sans-serif"
      >
        D
      </text>
    </svg>
  );
}
