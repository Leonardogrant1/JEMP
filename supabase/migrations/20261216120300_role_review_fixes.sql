-- Generator v3: Korrekturen nach dem Datencheck (Spec 4.4, Task 4).
-- Behebt die Lücken, die 20261216120200_prefill_exercise_roles.sql offen
-- gelassen hat (26 aktive Übungen ohne Rolle, 1 Plyo ohne plyo_direction),
-- und gibt den Anfänger-Kraftübungen mit Deckel (Spec §8: „Bodyweight Squat
-- 30 …“) die Rolle kraft samt role_max_level.kraft.
--
-- Pro Zeile: Grundfelder (strength_pattern, plyo_slot, plyo_direction; NULL =
-- bleibt wie es ist) UND die abgeleiteten Rollen-Felder explizit. Die Rollen
-- entsprechen bei Muster-/Plyo-Fixes genau dem, was die Regel aus 120200 mit
-- den ergänzten Grundfeldern liefert (Probelauf mit Rollback); die übrigen
-- sind Einzelentscheidungen. 120200 muss nicht erneut laufen.
--
-- v2 liest die Grundfelder mit:
-- - strength_pattern: nur Unterkörper-Übungen der Kategorie strength mit Region
--   quad/glute. Das Muster ist dasselbe, das v2 heute über den Region-Fallback
--   ableitet (quad → knee_dominant, glute → hinge). Die Kraft-Pools bleiben
--   gleich; neu ist nur, dass sie als leichte Ergänzung zählen dürfen
--   (lightCandidateSlugs verlangt ein gesetztes Muster).
-- - plyo_slot: echte Sprünge/Würfe ohne Slot kommen damit auch in v2 in den
--   Plyo-Block (vorher fehlte die Dosierung).
--
-- „PRÜFEN“ = mehrere Lesarten vertretbar, die naheliegendste ist gewählt.
-- Idempotent: aktualisiert nur Zeilen, die sich ändern, und setzt nur dort
-- updated_at = now().

with fix(slug, strength_pattern, plyo_slot, plyo_direction, roles, heavy_ok, focus, role_max_level) as (values
  -- ── Kraft ohne Muster (Squat-/Lunge-Varianten, Region quad) → knee_dominant ──
  -- dumbbell_bulgarian_split_squat: Bulgarian Split Squat ist kniedominant; Tag primary, Int 6 → heavy_ok.
  ('dumbbell_bulgarian_split_squat', 'knee_dominant', null, null, '{kraft}'::exercise_role[], true, null, null::jsonb),
  -- dumbbell_goblet_reverse_lunge: Ausfallschritt = kniedominant; nur Tag secondary → kein heavy_ok.
  ('dumbbell_goblet_reverse_lunge', 'knee_dominant', null, null, '{kraft}', false, null, null),
  -- dumbbell_lateral_lunge: seitlicher Ausfallschritt = kniedominant (Ebene frontal bleibt).
  ('dumbbell_lateral_lunge', 'knee_dominant', null, null, '{kraft}', false, null, null),
  -- dumbbell_sumo_squat: Kniebeuge-Variante; Tag primary, Int 5 → heavy_ok.
  ('dumbbell_sumo_squat', 'knee_dominant', null, null, '{kraft}', true, null, null),
  -- dumbbell_walking_lunge: Ausfallschritt = kniedominant.
  ('dumbbell_walking_lunge', 'knee_dominant', null, null, '{kraft}', false, null, null),
  -- goblet_squat: Kniebeuge-Variante; Tag primary, Int 5 → heavy_ok.
  ('goblet_squat', 'knee_dominant', null, null, '{kraft}', true, null, null),
  -- kettlebell_goblet_squat: wie goblet_squat.
  ('kettlebell_goblet_squat', 'knee_dominant', null, null, '{kraft}', true, null, null),
  -- kettlebell_sumo_squat: wie dumbbell_sumo_squat.
  ('kettlebell_sumo_squat', 'knee_dominant', null, null, '{kraft}', true, null, null),
  -- landmine_squat_to_press: PRÜFEN — Kniebeuge mit Drücken (auch push_vertical
  -- denkbar); Region quad, die Kniebeuge trägt die Last → knee_dominant.
  ('landmine_squat_to_press', 'knee_dominant', null, null, '{kraft}', true, null, null),

  -- ── Kraft ohne Muster (Hip Thrusts, Region glute) → hinge ──
  -- dumbbell_single_leg_hip_thrust: Hüftstreckung = hinge; Tag primary, Int 7 → heavy_ok.
  ('dumbbell_single_leg_hip_thrust', 'hinge', null, null, '{kraft}', true, null, null),
  -- single_leg_hip_thrust: Hüftstreckung = hinge; Tag primary, Int 6 → heavy_ok.
  ('single_leg_hip_thrust', 'hinge', null, null, '{kraft}', true, null, null),

  -- ── Anfänger-Kraft mit Deckel (Spec §8): Muster ergänzt, kraft + Deckel ──
  -- Alle tragen Tag secondary und hatten bisher nur aktivierung. In v2 füllen sie
  -- über den Region-Fallback schon heute Kraft-Slots bis zu ihrem max_level.
  -- bodyweight_squat: Kniebeuge, Deckel 30.
  ('bodyweight_squat', 'knee_dominant', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 30}'),
  -- sumo_squat: Kniebeuge, Deckel 30.
  ('sumo_squat', 'knee_dominant', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 30}'),
  -- banded_squat: Kniebeuge mit Band, Deckel 30.
  ('banded_squat', 'knee_dominant', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 30}'),
  -- walking_lunge: Ausfallschritt, Deckel 40.
  ('walking_lunge', 'knee_dominant', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 40}'),
  -- lateral_lunge: seitlicher Ausfallschritt, Deckel 40.
  ('lateral_lunge', 'knee_dominant', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 40}'),
  -- glute_bridge: Hüftstreckung = hinge, Deckel 30.
  ('glute_bridge', 'hinge', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 30}'),
  -- banded_glute_bridge: Hüftstreckung = hinge, Deckel 30.
  ('banded_glute_bridge', 'hinge', null, null, '{kraft,aktivierung}', false, null, '{"kraft": 30}'),

  -- ── Kraft-Kategorie ohne Muster, fachlich Accessory/Core (nur Rollen) ──
  -- sliding_leg_curl: PRÜFEN — Kniebeugung, kein Hinge; Hamstring-Prophylaxe wie
  -- lying_leg_curl → accessory/hamstring. Muster bleibt leer (v2 unverändert).
  ('sliding_leg_curl', null, null, null, '{accessory}', false, 'hamstring', null),
  -- leg_extension: PRÜFEN — Kniestrecker-Isolation, Tag nur accessory → accessory/knie
  -- (Knie/Patella). Muster bleibt leer.
  ('leg_extension', null, null, null, '{accessory}', false, 'knie', null),
  -- plate_pullover: PRÜFEN — Region core, Ebene transverse, Tag accessory → core
  -- (alternativ kuer). core_type bleibt leer (v2 unverändert).
  ('plate_pullover', null, null, null, '{core}', false, null, null),

  -- ── Plyo ohne plyo_slot / plyo_direction ──
  -- smith_machine_jump_squat: Sprung nach oben wie jump_squat → explosive/vertical.
  ('smith_machine_jump_squat', null, 'explosive', 'vertical', '{plyo}', false, null, null),
  -- crossover_plyo_push_up: Abdruck mit Flugphase wie clap_push_up → explosive.
  ('crossover_plyo_push_up', null, 'explosive', null, '{plyo}', false, null, null),
  -- plyo_push_up_taps: Abdruck mit Flugphase wie clap_push_up → explosive.
  ('plyo_push_up_taps', null, 'explosive', null, '{plyo}', false, null, null),
  -- plate_in_and_outs: PRÜFEN — schneller Rhythmus, Landung geht direkt in den
  -- nächsten Abdruck → reactive (alternativ explosive).
  ('plate_in_and_outs', null, 'reactive', null, '{plyo}', false, null, null),
  -- plyo_push_up_to_single_arm_plank: hatte nur core; Flugphase → explosive, dazu plyo.
  ('plyo_push_up_to_single_arm_plank', null, 'explosive', null, '{plyo,core}', false, null, null),
  -- explosive_cable_swing: PRÜFEN — Richtung fehlte; Ebene sagittal → horizontal
  -- (rotational denkbar, falls die Ausführung dreht).
  ('explosive_cable_swing', null, null, 'horizontal', '{plyo}', false, null, null),
  -- burpee_broad_jump: PRÜFEN — Kategorie conditioning, aber plyo_type maximal
  -- (darum keine kondition); Weitsprung → explosive/horizontal, Rolle plyo.
  ('burpee_broad_jump', null, 'explosive', 'horizontal', '{plyo}', false, null, null),

  -- ── Ohne Sprung, nur Rolle ──
  -- reverse_lunge_knee_drive: PRÜFEN — laut v2 (pool.ts) bewusst kein Sprung, darum
  -- kein plyo_slot. Ausfallschritt mit Kniehub für Gesäß/Hüftbeuger → aktivierung.
  ('reverse_lunge_knee_drive', null, null, null, '{aktivierung}', false, null, null),
  -- scapular_pull_up: PRÜFEN — Kategorie upper plyo, aber Schulterblatt-Aktivierung
  -- (Int 3, Tags warmup + accessory) → aktivierung (Oberkörper-Tag) + accessory/schulter.
  ('scapular_pull_up', null, null, null, '{accessory,aktivierung}', false, 'schulter', null),

  -- ── Sprint-Rahmen und Bahn-Drills → warmup_mobility ──
  -- Gehören fachlich ins Warm-up der Speed-Session (v2: Traben + Lauf-ABC +
  -- Steigerungsläufe, build-speed-session.ts). Keine mini_dosis: v2 hält sie
  -- bewusst aus den Workout-Warm-ups (SPEED_FRAMING_SLUGS, RUNNING_LANE_DRILL_SLUGS,
  -- sprint_in_place mit Int 5 über der Mini-Dosis-Grenze 4).
  -- PRÜFEN: Der v3-Rahmen (frame.ts) muss easy_jog, build_up_run, a_skip_drill und
  -- b_skip_drill weiter aus den Gym-Warm-ups halten (QA 09.10.: easy_jog im Gym-Warm-up).
  -- easy_jog: Traben, Start und Ende der Speed-Session.
  ('easy_jog', null, null, null, '{warmup_mobility}', false, null, null),
  -- build_up_run: Steigerungsläufe am Ende der Warm-up-Rampe.
  ('build_up_run', null, null, null, '{warmup_mobility}', false, null, null),
  -- a_skip_drill: Lauf-ABC.
  ('a_skip_drill', null, null, null, '{warmup_mobility}', false, null, null),
  -- b_skip_drill: Lauf-ABC.
  ('b_skip_drill', null, null, null, '{warmup_mobility}', false, null, null),
  -- sprint_in_place: stationärer Lauf-Drill.
  ('sprint_in_place', null, null, null, '{warmup_mobility}', false, null, null)
)
update exercises e
set strength_pattern = coalesce(f.strength_pattern::strength_pattern, e.strength_pattern),
    plyo_slot = coalesce(f.plyo_slot::plyo_slot, e.plyo_slot),
    plyo_direction = coalesce(f.plyo_direction::plyo_direction, e.plyo_direction),
    roles = f.roles,
    heavy_ok = f.heavy_ok,
    focus = f.focus::accessory_focus,
    role_max_level = f.role_max_level,
    updated_at = now()
from fix f
where e.slug = f.slug
  and (e.strength_pattern, e.plyo_slot, e.plyo_direction, e.roles, e.heavy_ok, e.focus, e.role_max_level)
    is distinct from (
      coalesce(f.strength_pattern::strength_pattern, e.strength_pattern),
      coalesce(f.plyo_slot::plyo_slot, e.plyo_slot),
      coalesce(f.plyo_direction::plyo_direction, e.plyo_direction),
      f.roles, f.heavy_ok, f.focus::accessory_focus, f.role_max_level);
