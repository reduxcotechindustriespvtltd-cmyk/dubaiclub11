/**
 * Prints the current admin sign-in code, for local development.
 *
 * The panel requires a second factor and always will — this just saves setting up an
 * authenticator app on a machine where the secret is a development credential anyway.
 * It reads the secret from the database rather than taking one on the command line, so
 * it cannot be pointed at a server whose database you do not already have.
 *
 *   pnpm admin:code
 */
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const email = process.argv[2] ?? 'admin@gamezone.test';

function secretFor(address) {
  const sql = `select "totpSecret" from "AdminUser" where email = '${address.replace(/'/g, "''")}'`;
  const out = execFileSync(
    'docker',
    ['exec', 'gamezone-postgres-1', 'psql', '-U', 'gamezone', '-d', 'gamezone', '-t', '-A', '-c', sql],
    { encoding: 'utf8' },
  ).trim();
  return out || null;
}

function code(secret, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const character of secret.toUpperCase()) {
    const index = alphabet.indexOf(character);
    if (index >= 0) bits += index.toString(2).padStart(5, '0');
  }
  const bytes = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(at / 1000 / 30), 4);
  const digest = createHmac('sha1', bytes).update(counter).digest();
  const offset = digest[digest.length - 1] & 0xf;
  const value =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(value % 1e6).padStart(6, '0');
}

const secret = secretFor(email);
if (!secret) {
  console.error(`No two-factor secret for ${email}. Has that admin signed in and enrolled yet?`);
  process.exit(1);
}

const secondsLeft = 30 - Math.floor((Date.now() / 1000) % 30);
// Under ten seconds the code will expire while it is being typed; lead with the next one.
if (secondsLeft < 10) {
  console.log(`\n  ${code(secret, Date.now() + 30_000)}   use this one — the current code expires in ${secondsLeft}s\n`);
} else {
  console.log(`\n  ${code(secret)}   valid for ${secondsLeft}s\n`);
}
