-- Familien für „höchstens eine Übung je Familie und Tag“ (18.12., Prüfpunkt 4).
-- Der Generator nimmt exercises.family, sonst die Bewegung aus dem Slug; einseitig
-- (einbeinig/einarmig) ist eine eigene Familie. Hier nur die Gruppen, die der
-- Slug nicht erkennt:
--   Plyo-Push-ups: bis zu 4 Varianten in einem Block (Handball)
--   einbeinige RDL-Varianten: SL RDL + Rotational SL RDL am selben Tag (Schwimmen)
--     → deadlift (einseitig), getrennt von den beidbeinigen Deadlifts
-- Dazu Nordic Hamstring Curl als Accessory: höchstens 5 Wiederholungen statt 8–12.
begin;

update exercises set family = 'plyo_push_up', updated_at = now()
where slug in (
  'clap_push_up', 'crossover_plyo_push_up', 'depth_push_up', 'incline_plyo_push_up',
  'kneeling_plyo_push_up', 'plyo_push_up_taps', 'wall_plyo_push_up'
);

update exercises set family = 'deadlift', updated_at = now()
where slug in (
  'bodyweight_single_leg_rdl', 'cross_body_kettlebell_deadlift', 'rotational_single_leg_rdl',
  'single_leg_rdl_lateral_reach', 'sl_romanian_deadlift'
);

update exercises
set dosing_override = coalesce(dosing_override, '{}'::jsonb) || '{"max_reps": 5}'::jsonb, updated_at = now()
where slug = 'nordic_hamstring_curl';

commit;
