-- Dosierungsregeln für die Füller-Blöcke vervollständigt.
--
--   - Auf Zeit (accessory + optional): Übungen, die nur auf Zeit gemessen
--     werden und keine Isometrie sind (Vertical Bar Catch, Heel Walk, Toe
--     Walk), hatten keine Regel und fielen aus dem Pool. Unabhängig vom Ziel:
--     Stufe 1 2 × 20 s, Stufe 2+3 3 × 30 s, 30 s Pause.
--   - Optional auf Wiederholungen: der Block läuft ab jetzt über dosing_rules
--     statt über das LLM (RULE_DOSED_BLOCK_TYPES). Unabhängig vom Ziel:
--     Stufe 1 2 × 10–15, Stufe 2+3 3 × 10–15, 45 s Pause.
--
-- Die Werte stehen auch in DOSING_RULE_SEED
-- (externals/jemp-temporal-worker/src/plan-generation/v2/dosing-rules-seed.ts)
-- und sind per Test gegen diese Datei gepinnt. Idempotent.
-- DEPLOY-KOPPLUNG: vor dem Worker einspielen — ohne die Optional-Regeln fällt
-- dort jede Übung aus dem Pool.

begin;
set local lock_timeout = '5s';

insert into public.dosing_rules
  (block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds)
values
  ('accessory', null, 'default', 1, 'seconds', 2, null, null, 20, 30),
  ('accessory', null, 'default', 2, 'seconds', 3, null, null, 30, 30),
  ('accessory', null, 'default', 3, 'seconds', 3, null, null, 30, 30),
  ('optional', null, 'default', 1, 'reps', 2, 10, 15, null, 45),
  ('optional', null, 'default', 2, 'reps', 3, 10, 15, null, 45),
  ('optional', null, 'default', 3, 'reps', 3, 10, 15, null, 45),
  ('optional', null, 'default', 1, 'seconds', 2, null, null, 20, 30),
  ('optional', null, 'default', 2, 'seconds', 3, null, null, 30, 30),
  ('optional', null, 'default', 3, 'seconds', 3, null, null, 30, 30)
on conflict on constraint dosing_rules_unique do nothing;

commit;
