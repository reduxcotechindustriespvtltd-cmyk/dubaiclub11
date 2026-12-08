-- A desk role: deposits, players and alerts only.
--
-- Added rather than replacing anything, so every existing admin keeps the role they
-- have. Guarded because ALTER TYPE ... ADD VALUE is not transactional and re-running a
-- migration that already applied would otherwise fail the whole deploy.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'public."AdminRole"'::regtype AND enumlabel = 'CASHIER'
  ) THEN
    ALTER TYPE "AdminRole" ADD VALUE 'CASHIER';
  END IF;
END
$$;
