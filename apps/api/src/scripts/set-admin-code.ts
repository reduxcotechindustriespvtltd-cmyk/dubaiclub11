/**
 * Sets, or clears, an admin account's static second-factor code.
 *
 * Usage:
 *   node dist/scripts/set-admin-code.js <email> <code>   set it
 *   node dist/scripts/set-admin-code.js <email> --clear  remove it
 *
 * The code is stored hashed, so it can be set but never read back. Clearing it leaves
 * the account on its authenticator; clearing it from an account that has no
 * authenticator sends that account back to enrolment on its next sign-in, which is
 * the safe outcome rather than a lockout.
 *
 * Every open session for the account ends, the same as a password change: whoever is
 * already signed in there may be the reason the code is being changed.
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

/** Six digits, matching the shape of the authenticator codes the field already takes. */
const CODE = /^\d{6}$/;

async function main(): Promise<void> {
  const [email, code] = process.argv.slice(2);
  if (!email || !code) throw new Error('Usage: set-admin-code <email> <code|--clear>');

  const clearing = code === '--clear';
  if (!clearing && !CODE.test(code)) {
    throw new Error('The code must be exactly six digits, like 534235');
  }

  const prisma = new PrismaClient();
  try {
    const admin = await prisma.adminUser.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, role: true, totpConfirmedAt: true },
    });
    if (!admin) throw new Error(`No admin with the address ${email.toLowerCase()}`);

    await prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        staticCodeHash: clearing ? null : await bcrypt.hash(code, 12),
        // Ends every token cut before now, so a session opened with the old code stops.
        sessionsValidFrom: new Date(),
        failedAttempts: 0,
        lockedUntil: null,
      },
    });

    console.log('');
    console.log(`  ${admin.email} (${admin.role})`);
    console.log(clearing ? '  static code cleared' : `  static code set to ${code}`);
    if (!clearing && !admin.totpConfirmedAt) {
      console.log('  this account has no authenticator, so the code is its only second factor');
    }
    console.log('  open sessions on this account have been ended');
    console.log('');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((cause: unknown) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exit(1);
});
