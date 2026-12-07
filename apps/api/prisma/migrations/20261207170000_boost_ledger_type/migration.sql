-- The welcome boost, as its own ledger type.
--
-- Separate from WIN on purpose: a game's actual return is measured by summing BET
-- against WIN, and folding a promotion into WIN would make every game look like it pays
-- more than its published table says. The boost is a credit on top of a win, recorded as
-- one, so it can be reported on, audited and switched off without touching the games.

ALTER TYPE "LedgerType" ADD VALUE 'BOOST';
