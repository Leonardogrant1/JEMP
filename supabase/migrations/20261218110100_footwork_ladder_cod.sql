-- Leiter, Fußarbeit und COD neu eingeordnet (18.12., Generator v3).
-- Idempotent: nur Updates auf feste Werte, Inserts mit on conflict.

-- 1. Dosierung Fußarbeit im Plyo-Block: Durchgänge (Leiterlängen) bzw. Sekunden.
insert into public.dosing_rules (block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds) values
  ('plyo', null, 'footwork', 1, 'reps', 3, 2, 2, null, 60),
  ('plyo', null, 'footwork', 2, 'reps', 3, 3, 3, null, 60),
  ('plyo', null, 'footwork', 3, 'reps', 4, 3, 3, null, 60),
  ('plyo', null, 'footwork', 1, 'seconds', 3, null, null, 10, 45),
  ('plyo', null, 'footwork', 2, 'seconds', 3, null, null, 12, 45),
  ('plyo', null, 'footwork', 3, 'seconds', 4, null, null, 12, 45)
on conflict (block_type, goal, slot, stufe, unit) do nothing;

-- 2. Ickey Shuffle: Warm-up (Hauptzweck) und Fußarbeit im Plyo-Block, kein COD.
--    max_reps 4: im Warm-up höchstens 4 Leiterlängen statt 8–10.
update public.exercises set
  roles = array['mini_dosis', 'plyo']::exercise_role[],
  plyo_type = 'submaximal', plyo_slot = 'footwork', plyo_direction = 'lateral', power_type = 'plyometric',
  dosing_override = '{"max_reps": 4}'::jsonb,
  -- war {"cod": 30}; ohne Eintrag gälte max_level 30 und sperrte den Plyo-Block ab Level 30.
  role_max_level = '{"plyo": 100, "mini_dosis": 100}'::jsonb,
  -- Für alle Level geeignet (sonst fällt er aus jedem strikten Pool, z. B. Sprint-Warm-up).
  max_level = 100,
  crosses_feet = false, fight_stance = false
where slug = 'agility_ladder_ickey_shuffle';

-- 3. Single-Leg Hops in der Leiter: reaktiver Plyo (schnelle Füße), ab Mittel, kein Warm-up/COD.
--    max_reps 1: eine Wiederholung ist eine Leiterlänge (~10 Kontakte) pro Bein → 3 × 1 ≈ 30 Kontakte je Bein.
update public.exercises set
  category_id = (select id from public.categories where slug = 'lower_body_plyometrics'),
  roles = array['plyo']::exercise_role[],
  plyo_type = 'submaximal', plyo_slot = 'reactive', plyo_direction = 'horizontal', power_type = 'plyometric',
  min_level = 45,
  dosing_override = '{"max_reps": 1}'::jsonb,
  crosses_feet = false, fight_stance = false
where slug = 'agility_ladder_single_leg_hops';

-- Hurdle Hops: eine Wiederholung ist ein Durchgang durch die Reihe (~5–6 Hürden).
-- max_reps 2 → 3 × 2 ≈ 30–36 Kontakte statt 90–180 (wie die Leiter-Hops ~30).
update public.exercises set dosing_override = '{"max_reps": 2}'::jsonb where slug = 'hurdle_hops';

-- 4. Carioca und Lateral Shuffle: nur Warm-up, kein COD mehr. Carioca überkreuzt die Füße → nie für Kampfsport.
update public.exercises set roles = array['mini_dosis']::exercise_role[], crosses_feet = true where slug = 'carioca';
update public.exercises set roles = array['mini_dosis']::exercise_role[], intensity_score = 4 where slug = 'lateral_shuffle';

-- 5. Echtes COD (505, 5-10-5, T-Drill): Hütchen nicht Pflicht, Markierung frei wählbar.
delete from public.exercise_equipments
where exercise_id in (select id from public.exercises where slug in ('agility_505', 'pro_agility_shuttle', 't_drill'))
  and equipment_id = (select id from public.equipments where slug = 'agility_cones');

update public.exercises set
  description = description || ' Mark the points with cones or e.g. shoes or bottles.',
  description_i18n = description_i18n
    || jsonb_build_object('en', (description_i18n->>'en') || ' Mark the points with cones or e.g. shoes or bottles.')
    || jsonb_build_object('de', (description_i18n->>'de') || ' Markiere die Punkte mit Hütchen oder z. B. Schuhen oder Flaschen.')
where slug in ('agility_505', 'pro_agility_shuttle', 't_drill')
  and description not like '%shoes or bottles%';

-- T-Drill: beide Seiten gleich oft (der 5-10-5 sagt es schon, der 505 wechselt das Wendebein).
update public.exercises set
  description = description || ' Change the starting direction on every run.',
  description_i18n = description_i18n
    || jsonb_build_object('en', (description_i18n->>'en') || ' Change the starting direction on every run.')
    || jsonb_build_object('de', (description_i18n->>'de') || ' Startrichtung bei jedem Durchgang wechseln.')
where slug = 't_drill' and description not like '%starting direction on every run%';

-- 6. Leiter-Gewicht 0 für Kraft- und Ausdauersport (sonst gilt der Standard 1).
insert into public.sport_priorities (athletic_group, sport_id, dimension, key, weight)
select null, s.id, 'footwork', 'ladder', 0
from public.sports s
where s.slug in ('powerlifting', 'weightlifting', 'bodybuilding', 'running', 'cycling', 'swimming', 'triathlon')
on conflict (athletic_group, sport_id, dimension, key) do nothing;
