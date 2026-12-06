-- Rename the two columns the rupee rescale renamed in code but not in the database.
--
-- The rescale edited `20261116095115_init` and `20261120125437_wheel_spins` in place.
-- An already-applied migration is never re-run, so every database created before that
-- edit still carries the original column names while the Prisma client asks for the new
-- ones — missions and the wheel fail with P2022 until this runs.
--
-- Guarded rather than a bare ALTER: a database created *after* the edit already has the
-- new names, and must not error here. Each rename happens only if the old column is
-- still present and the new one is not, so this is safe to apply to either.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'Mission' AND column_name = 'rewardCoins'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'Mission' AND column_name = 'rewardRupees'
  ) THEN
    ALTER TABLE "Mission" RENAME COLUMN "rewardCoins" TO "rewardRupees";
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'WheelSpin' AND column_name = 'coins'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'WheelSpin' AND column_name = 'Rupees'
  ) THEN
    ALTER TABLE "WheelSpin" RENAME COLUMN "coins" TO "Rupees";
  END IF;
END
$$;
