-- Lowers the smallest accepted bet to ₹50 on every game.
--
-- The seed only ever writes these limits once, so that an operator who has tuned a
-- game's range in the panel does not have it reset by the next deploy. That is the
-- right behaviour and it is why this has to be an explicit update rather than a
-- redeploy: the rows already exist, and the seed will leave them exactly as they are.
--
-- The maximum is untouched. Only the floor moves, so the three smallest chips the
-- stake row already carries — ₹50, ₹100, ₹200 — become usable rather than hidden.

\echo '=== before ==='
SELECT value->>'minBet' AS min_bet, value->>'maxBet' AS max_bet, count(*) AS games
FROM "GameConfig" WHERE key = 'betLimits' GROUP BY 1, 2 ORDER BY 1;

UPDATE "GameConfig"
SET value = jsonb_set(value::jsonb, '{minBet}', '"50"')
WHERE key = 'betLimits';

\echo '=== after ==='
SELECT value->>'minBet' AS min_bet, value->>'maxBet' AS max_bet, count(*) AS games
FROM "GameConfig" WHERE key = 'betLimits' GROUP BY 1, 2 ORDER BY 1;
