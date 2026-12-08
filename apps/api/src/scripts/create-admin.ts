/**
 * Creates one admin account from the command line.
 *
 * The team page is the ordinary way to do this and stays so — it audits who invited
 * whom. This exists for the first account of a new role, which has to be made before
 * anybody with the right to make it is signed in.
 *
 * Usage: node dist/scripts/create-admin.js <email> <name> <ROLE>
 *
 * It prints a one-time password once and never again. Two-factor is still mandatory:
 * the holder enrols an authenticator on first sign-in and can reach nothing until
 * they have.
 */
import { randomBytes } from 'node:crypto';
import { AdminRole, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

async function main(): Promise<void> {
  const [email, name, role] = process.argv.slice(2);
  if (!email || !name || !role) {
    throw new Error('Usage: create-admin <email> <name> <ROLE>');
  }
  if (!(role in AdminRole)) {
    throw new Error(`Unknown role ${role}. One of: ${Object.keys(AdminRole).join(', ')}`);
  }

  const prisma = new PrismaClient();
  try {
    const address = email.toLowerCase();
    if (await prisma.adminUser.findUnique({ where: { email: address } })) {
      throw new Error(`An admin with the address ${address} already exists`);
    }

    // Same shape as the invite flow: 18 random bytes, long enough to need no
    // complexity rule, replaced by the holder's own password whenever they choose.
    const password = randomBytes(18).toString('base64url');
    const created = await prisma.adminUser.create({
      data: {
        email: address,
        name,
        role: role as AdminRole,
        passwordHash: await bcrypt.hash(password, 12),
      },
      select: { id: true, email: true, role: true },
    });

    console.log('');
    console.log('  account   ', created.email);
    console.log('  role      ', created.role);
    console.log('  password  ', password);
    console.log('');
    console.log('  Shown once. Two-factor is set up on first sign-in.');
    console.log('');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((cause: unknown) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exit(1);
});
