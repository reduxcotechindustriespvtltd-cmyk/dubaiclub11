# Deployment — 5 December 2026

The stack running on the Netcup VPS, how it got there, and what is deliberately not
done yet.

## Host

| | |
|---|---|
| Provider | Netcup, Nuremberg (VPS 500 G12.5) |
| IP | 152.53.207.140 |
| OS | Ubuntu 24.04.5 LTS |
| Specs | 2 vCPU, 4 GB RAM, 64 GB disk |
| Timezone | Asia/Kolkata |
| Code | `/srv/gamezone`, owned by `deploy` |

Credentials live outside this repo. Nothing in `git` contains a secret.

## Access

- `deploy` user with passwordless sudo, SSH key only.
- **Root SSH login is disabled** (`/etc/ssh/sshd_config.d/01-noroot.conf`). Password
  authentication was already off. Both were verified from a second session before the
  first was closed.
- `deploy` has NOPASSWD sudo because the account has no password at all — key-only
  login means `sudo` could not otherwise be used. Anyone holding the `deploy` key
  therefore holds root, which is the same level the root key gave before. Worth
  knowing at handover: rotating that one key rotates all of it.
- UFW allows 22, 80, 443. Fail2ban and unattended-upgrades were already active.
- 4 GB swap added (`/swapfile`, swappiness 10). Two Next.js builds do not fit in 4 GB
  of RAM without it.

## URLs

Temporary, on `nip.io` wildcard DNS — `<anything>.152.53.207.140.nip.io` resolves to
the server, so Let's Encrypt issues real certificates with nothing registered and
nothing in anyone's name.

| | |
|---|---|
| Site | https://152.53.207.140.nip.io |
| API | https://api.152.53.207.140.nip.io |
| Admin | https://admin.152.53.207.140.nip.io |

**Moving to the client's real domain** is an `.env` change
(`SITE_DOMAIN`, `API_DOMAIN`, `ADMIN_DOMAIN`, `PUBLIC_API_URL`, `PUBLIC_SOCKET_URL`,
`WEB_ORIGIN`, `COOKIE_DOMAIN`) plus **a rebuild of the web and admin images** —
`PUBLIC_API_URL` is baked in at build time, not read at runtime.

## Running the stack

```bash
cd /srv/gamezone/infra
docker compose -f docker-compose.prod.yml --env-file ../.env up -d
docker compose -f docker-compose.prod.yml --env-file ../.env exec api npx prisma migrate deploy
```

Nine containers: postgres, pgbouncer, valkey, api, api-worker, web, admin, caddy,
backup. Postgres is tuned down for a 4 GB box (`PG_SHARED_BUFFERS=512MB`,
`PG_EFFECTIVE_CACHE_SIZE=1536MB`) — the compose defaults assume a much larger host.

Container logs rotate at 10 MB × 5 files per service, so the 64 GB disk cannot fill
from logging.

### Updating the code

`rsync` from the development machine. Use `--inplace` for files that are bind-mounted
into a container as single files (`infra/caddy/Caddyfile` is one): without it rsync
writes a temp file and renames, the inode changes, and the container keeps serving the
old content while the host shows the new.

## Verified on deploy

- All nine containers healthy.
- Let's Encrypt certificates issued for all three hostnames; HTTP redirects to HTTPS.
- Migrations and seed applied — 17 games, 3 pages, 5 missions.
- Admin account created; login returns `ENROLMENT_REQUIRED`, so TOTP cannot be skipped.
- A live 30s colour round publishing its `seedHash` with `seed` still null.
- 20/20 requests through Caddy's dynamic upstream returned 200.
- A real signup recorded the true client IP, not the proxy's container address.
- `backup.sh` produced a 117 KB dump plus an uploads archive.
- The free-coin notice renders, and no deposit/withdraw wording appears anywhere
  except inside that notice saying Rupees *cannot* be withdrawn.

## Deliberately not done

- **UFW is not locked to Cloudflare ranges.** There is no Cloudflare in front yet.
  Restricting 80/443 to Cloudflare's ranges now would make the site unreachable. That
  step belongs with the real domain, together with proxied A records and SSL/TLS mode
  Full (strict).
- **No SCP snapshot.** That is taken from the Netcup server control panel, not from
  the machine. Take one now that the stack is up.
- `owner@gamezone.local` is a placeholder admin address. Replace it with the client's
  real address before handover and have him set his own password and TOTP.
- The seeded Terms and Privacy pages are placeholder copy and still need legal review.

## Things that only break away from a developer's machine

Recorded because each cost time and each will recur on a fresh clone:

1. `pnpm install --frozen-lockfile` fails on pnpm 12 unless `pnpm-workspace.yaml`
   approves every package with a build script. Local installs pass only because
   `node_modules` predates the package.
2. `apps/admin/public` is not tracked by git — git does not store empty directories —
   and `Dockerfile.admin` copies it. Kept alive with a `.gitkeep`.
3. `pnpm deploy --prod` does not carry the generated Prisma client. It must be
   regenerated against the deployed tree or every Prisma enum is `undefined` at
   runtime.
4. `prisma` and `ts-node` are dev dependencies, so anything the runbook runs inside the
   runtime container must either be a production dependency or ship compiled.
5. Next.js standalone reads `PORT` at runtime. `EXPOSE` in a Dockerfile documents a
   port; it does not bind one.
6. In a Caddyfile, write `{http.vars.client_ip}`. The `{client_ip}` shorthand expands
   to `{http.request.client_ip}`, which is not a real placeholder, and Caddy forwards
   an unknown placeholder as literal text.
