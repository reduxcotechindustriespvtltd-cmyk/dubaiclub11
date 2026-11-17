/**
 * The interface icon set: one stroke weight, one corner treatment, one 24x24 grid.
 * Emoji were standing in for these, which renders a different picture on every phone
 * and reads as a placeholder.
 */

type IconProps = { className?: string };

function Icon({ children, className = 'h-5 w-5' }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.6 10.4 12 3.8l8.4 6.6V20a1 1 0 0 1-1 1h-4.6v-5.6H9.2V21H4.6a1 1 0 0 1-1-1Z" />
  </Icon>
);

export const ColourIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="9" cy="9" r="5" />
    <circle cx="15.5" cy="15" r="5" />
  </Icon>
);

export const MissionsIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.4" />
    <path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2" />
  </Icon>
);

export const RanksIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M7 4h10v5a5 5 0 0 1-10 0Z" />
    <path d="M7 5.5H4.6V7a3.4 3.4 0 0 0 3 3.4M17 5.5h2.4V7a3.4 3.4 0 0 1-3 3.4" />
    <path d="M12 14v3.4M8.6 20.4h6.8l-.8-3H9.4Z" />
  </Icon>
);

export const CoinIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8.4" />
    <circle cx="12" cy="12" r="4.4" />
    <path d="M8.2 7.6a6 6 0 0 0-1.6 2.2" />
  </Icon>
);

export const WalletIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.8 8.6A2.4 2.4 0 0 1 6.2 6.2h11.4a2.2 2.2 0 0 1 2.2 2.2v1" />
    <rect x="3.8" y="8.6" width="16.4" height="10.6" rx="2.6" />
    <path d="M20.2 12.6h-3a1.9 1.9 0 0 0 0 3.8h3" />
  </Icon>
);

export const ProfileIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="8.4" r="3.8" />
    <path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" />
  </Icon>
);

export const SunIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7" />
  </Icon>
);

export const MoonIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" />
  </Icon>
);

export const LockIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="4.8" y="10.4" width="14.4" height="9.8" rx="2.4" />
    <path d="M8.4 10.4V7.8a3.6 3.6 0 0 1 7.2 0v2.6" />
  </Icon>
);

/** The brand mark: the coin from the app icon, at interface scale. */
export const BrandMark = ({ className = 'h-7 w-7' }: IconProps) => (
  <svg viewBox="0 0 32 32" aria-hidden className={className}>
    <defs>
      <linearGradient id="brand-mark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#a78bfa" />
        <stop offset="55%" stopColor="#7c3aed" />
        <stop offset="100%" stopColor="#16c784" />
      </linearGradient>
    </defs>
    <circle cx="16" cy="16" r="15" fill="url(#brand-mark)" />
    <circle cx="16" cy="16" r="10.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="49 17" transform="rotate(-45 16 16)" />
    <text
      x="16"
      y="20.6"
      textAnchor="middle"
      fontSize="13"
      fontWeight="800"
      fill="#fff"
      fontFamily="system-ui, sans-serif"
    >
      G
    </text>
  </svg>
);
