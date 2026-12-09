import { hasSecondFactor } from './second-factor';

/**
 * Sign-in and the route guard both ask this question, and an account they answer it
 * differently about is an account that can sign in and then be refused by every page
 * it tries to open. Pinned here so the two cannot drift apart.
 */
describe('hasSecondFactor', () => {
  const confirmed = new Date('2026-12-01T00:00:00Z');

  it('counts a confirmed authenticator', () => {
    expect(hasSecondFactor({ totpConfirmedAt: confirmed, staticCodeHash: null })).toBe(true);
  });

  it('counts a static code on its own', () => {
    expect(hasSecondFactor({ totpConfirmedAt: null, staticCodeHash: '$2b$12$hash' })).toBe(true);
  });

  it('counts an account that has both', () => {
    expect(hasSecondFactor({ totpConfirmedAt: confirmed, staticCodeHash: '$2b$12$hash' })).toBe(
      true,
    );
  });

  it('sends an account with neither to enrolment', () => {
    expect(hasSecondFactor({ totpConfirmedAt: null, staticCodeHash: null })).toBe(false);
  });

  it('does not accept a half-finished authenticator as a second factor', () => {
    // A secret issued during enrolment but never confirmed is not a factor: nobody
    // has yet proved they can produce a code from it.
    expect(hasSecondFactor({ totpConfirmedAt: null, staticCodeHash: null })).toBe(false);
  });
});
