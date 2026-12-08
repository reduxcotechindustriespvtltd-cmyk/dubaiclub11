import { UserStatus } from '@prisma/client';
import { isBlocked, blockedMessage } from './blocked';

/**
 * A timed block has to lift itself.
 *
 * Nothing sweeps the table to clear expired blocks, so the expiry is read on every
 * request instead. That makes the comparison below the only thing standing between a
 * player and a block that never ends, which is why it is pinned here: a block sold as
 * "one day" that quietly turns permanent is a worse failure than one that never applied.
 */
describe('isBlocked', () => {
  const NOW = new Date('2026-12-09T12:00:00Z');
  const at = (iso: string) => new Date(iso);

  it('leaves an active account alone', () => {
    expect(isBlocked({ status: UserStatus.ACTIVE, blockedUntil: null }, NOW)).toBe(false);
  });

  it('ignores a leftover expiry on an account that is no longer blocked', () => {
    // Unblocking clears the date, but a stale one must never resurrect the block.
    expect(
      isBlocked({ status: UserStatus.ACTIVE, blockedUntil: at('2027-01-01T00:00:00Z') }, NOW),
    ).toBe(false);
  });

  it('treats a block with no expiry as permanent', () => {
    expect(isBlocked({ status: UserStatus.BLOCKED, blockedUntil: null }, NOW)).toBe(true);
    expect(isBlocked({ status: UserStatus.BLOCKED }, NOW)).toBe(true);
  });

  it('holds a block that still has time on it', () => {
    expect(
      isBlocked({ status: UserStatus.BLOCKED, blockedUntil: at('2026-12-10T12:00:00Z') }, NOW),
    ).toBe(true);
  });

  it('lets an expired block go without anything having to run', () => {
    expect(
      isBlocked({ status: UserStatus.BLOCKED, blockedUntil: at('2026-12-08T12:00:00Z') }, NOW),
    ).toBe(false);
  });

  it('releases exactly on the stroke of the expiry', () => {
    expect(isBlocked({ status: UserStatus.BLOCKED, blockedUntil: NOW }, NOW)).toBe(false);
  });
});

describe('blockedMessage', () => {
  const NOW = new Date('2026-12-09T12:00:00Z');

  it('says a permanent block is permanent rather than naming a date', () => {
    const message = blockedMessage({ blockedUntil: null }, NOW);
    expect(message).toContain('blocked');
    expect(message).not.toMatch(/\d{4}/);
  });

  it('tells a player with a timed block when it ends', () => {
    const message = blockedMessage({ blockedUntil: new Date('2026-12-11T00:00:00Z') }, NOW);
    expect(message).toMatch(/36 hours/);
  });
});
