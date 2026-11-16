/**
 * Creates (or resets the password of) an admin account.
 *
 *   pnpm --filter @gamezone/api exec ts-node --compiler-options '{"module":"commonjs"}' \
 *     prisma/create-admin.ts owner@example.com "Jo Owner" OWNER
 *
 * The password is read from ADMIN_PASSWORD, or generated and printed once. Two-factor is
 * not set up here: the account enrols a TOTP app on its first sign-in and cannot reach any
 * other admin route until it has.
 */
import { AdminRole, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const [email, name = 'Administrator', role = 'OWNER'] = process.argv.slice(2);
  if (!email) throw new Error('Usage: create-admin.ts <email> [name] [role]');
  if (!(role in AdminRole)) {
    throw new Error(`Role must be one of ${Object.keys(AdminRole).join(', ')}`);
  }

  const password = process.env.ADMIN_PASSWORD ?? randomBytes(12).toString('base64url');
  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.adminUser.upsert({
    where: { email: email.toLowerCase() },
    update: { passwordHash, name, role: role as AdminRole, disabledAt: null },
    create: { email: email.toLowerCase(), passwordHash, name, role: role as AdminRole },
  });

  console.log(`Admin ready: ${admin.email} (${admin.role})`);
  if (!process.env.ADMIN_PASSWORD) {
    console.log(`Password (shown once): ${password}`);
  }
  console.log('Two-factor enrolment happens on first sign-in and is mandatory.');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
