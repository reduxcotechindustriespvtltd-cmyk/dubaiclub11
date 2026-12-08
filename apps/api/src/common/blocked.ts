import { UserStatus } from '@prisma/client';

/**
 * Whether an account is blocked right now.
 *
 * A temporary block carries the moment it lifts, and once that moment has passed it is
 * simply not a block any more. Read rather than swept: nothing has to run on a schedule
 * to free an account, so a worker that is down cannot leave somebody locked out past
 * their time.
 */
export function isBlocked(
  user: { status: UserStatus; blockedUntil?: Date | null },
  now = new Date(),
): boolean {
  if (user.status !== UserStatus.BLOCKED) return false;
  // No expiry means permanent.
  if (!user.blockedUntil) return true;
  return user.blockedUntil.getTime() > now.getTime();
}

/** What to tell somebody who cannot get in, without naming the internal reason. */
export function blockedMessage(user: { blockedUntil?: Date | null }, now = new Date()): string {
  if (!user.blockedUntil) return 'This account has been blocked. Contact support.';
  const hours = Math.max(1, Math.ceil((user.blockedUntil.getTime() - now.getTime()) / 3_600_000));
  return hours <= 48
    ? `This account is blocked for another ${hours} hour${hours === 1 ? '' : 's'}.`
    : `This account is blocked until ${user.blockedUntil.toDateString()}.`;
}
