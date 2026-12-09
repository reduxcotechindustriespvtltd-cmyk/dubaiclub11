-- A fixed second-factor code, as an alternative to an authenticator app.
--
-- Nullable and null for every existing account, so nothing changes for anybody who
-- already has TOTP: this only adds a second way to pass the second factor, it does
-- not weaken the first one. Stored hashed like a password, because a code somebody
-- types is a secret whether or not it changes.
ALTER TABLE "AdminUser" ADD COLUMN IF NOT EXISTS "staticCodeHash" TEXT;
