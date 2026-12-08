import { loadGameModeConfig, type GameModeConfig } from './game-mode.config';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  webOrigin: string[];
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessTtl: string;
    refreshTtlDays: number;
  };
  adminJwtSecret: string;
  cookieDomain: string | undefined;
  redisUrl: string;
  /** The scheduler must run in exactly one process; every other replica leaves it off. */
  runScheduler: boolean;
  crashSalt: string;
  /// The highest multiplier a crash round may reach. Published on the game screen.
  crashMaxMultiplier: number;
  bcryptRounds: number;
  /**
   * Credentials for game suppliers. Absent by default: no supplier is connected until
   * somebody signs one and puts its keys in the environment, and an adapter without
   * credentials refuses to open its games rather than half-working.
   */
  providers: {
    demo: { secret: string | undefined; launchUrl: string | undefined };
  };
  /// Where operator-uploaded artwork is written, and the path it is served from.
  uploads: { directory: string; publicPath: string };
  /**
   * Difficulty modes. Loaded and validated here so a bad value stops the process at
   * boot, next to the other required settings, rather than on the first bet of the day.
   */
  gameMode: GameModeConfig;
}

/**
 * The crash ceiling, checked at startup.
 *
 * Below 2x the game would be unplayable — the betting window alone takes the multiplier
 * past small numbers — so a figure that low is a mistake rather than a policy.
 */
function crashCap(): number {
  const raw = process.env.CRASH_MAX_MULTIPLIER;
  if (raw === undefined || raw === '') return 50;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 2) {
    throw new Error(
      `CRASH_MAX_MULTIPLIER must be a number of 2 or more, not ${JSON.stringify(raw)}`,
    );
  }
  return value;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  webOrigin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET'),
    refreshSecret: required('JWT_REFRESH_SECRET'),
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS ?? 30),
  },
  adminJwtSecret: required('ADMIN_JWT_SECRET'),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  runScheduler: process.env.RUN_SCHEDULER === 'true',
  crashSalt: required('CRASH_PUBLIC_SALT'),
  crashMaxMultiplier: crashCap(),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 12),
  gameMode: loadGameModeConfig(),
  providers: {
    demo: {
      secret: process.env.PROVIDER_DEMO_SECRET,
      launchUrl: process.env.PROVIDER_DEMO_LAUNCH_URL,
    },
  },
  uploads: {
    directory: process.env.UPLOAD_DIR ?? `${process.cwd()}/uploads`,
    publicPath: process.env.UPLOAD_PUBLIC_PATH ?? '/uploads',
  },
});
