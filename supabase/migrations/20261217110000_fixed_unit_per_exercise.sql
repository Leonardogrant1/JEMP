-- Eine feste Einheit pro Übung (17.12., Leonardo): Wdh. oder Zeit.
--
-- Der Generator wählt die Einheit nicht mehr (v3 ohne KI), also legt die
-- Übung sie fest. „reps_or_duration" und „distance" fallen weg: 175 Übungen
-- werden Wdh., 4 werden Zeit (Notion „JEMP – Einheit pro Übung", alle 179
-- von Leonardo geprüft). Läufe zählen als Wdh. (Anzahl der Läufe), die Strecke
-- steht als Hinweis ohne Maßband in der Beschreibung; gemessene Meter gibt es
-- nur noch in den Assessments.
--
-- Folgen:
--  * Cooldown und Mobility kannten nur Sekunden-Regeln — Wdh.-Übungen dort
--    (Neck Circles, Thoracic Extension …) bekommen eigene Wdh.-Regeln.
--  * Sled Pull/Push und Sled Sprint Push: 1 Wdh. = 1 Bahn, die Regel-
--    Dosierung (Accessory 3×8–12) wird auf 1 Wdh. pro Satz gedeckelt.
--  * Der Check erlaubt nur noch reps und duration.
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

update exercises set measurement_type = 'duration', updated_at = now()
where slug in ('burpee', 'star_jump', 'wrist_mobility_circles', 'wrist_mobility_routine')
  and measurement_type <> 'duration';

update exercises set measurement_type = 'reps', updated_at = now()
where slug in (
  'acceleration_sprint_10m',
  'agility_505',
  'agility_ladder_ickey_shuffle',
  'agility_ladder_single_leg_hops',
  'assisted_pistol_squat',
  'atg_split_squat',
  'back_extension_45deg',
  'banded_ankle_distraction',
  'banded_bent_over_row',
  'banded_bicycle',
  'banded_chest_press',
  'banded_chest_press_floor',
  'banded_external_rotation',
  'banded_face_pull',
  'banded_glute_bridge',
  'banded_good_morning',
  'banded_hip_flexor_march',
  'banded_kickback',
  'banded_lateral_raise',
  'banded_monster_walk',
  'banded_overhead_press',
  'banded_romanian_deadlift',
  'banded_row',
  'banded_side_lying_hip_abduction',
  'banded_squat',
  'banded_standing_hip_extension',
  'banded_standing_hip_flexion',
  'barbell_clean_and_press',
  'barbell_standing_calf_raise',
  'bodyweight_good_morning',
  'bodyweight_squat',
  'build_up_run',
  'bulgarian_split_squat_high_knee_jump',
  'burpee_broad_jump',
  'cable_chop',
  'cable_external_rotation',
  'calf_raise_bilateral',
  'cossack_squat',
  'decline_push_up',
  'deep_lunge_rotation',
  'double_dumbbell_clean',
  'double_dumbbell_clean_and_press',
  'double_dumbbell_swing',
  'dowel_overhead_squat',
  'dumbbell_clean',
  'dumbbell_curl_to_press',
  'dumbbell_floor_press',
  'dumbbell_goblet_reverse_lunge',
  'dumbbell_hip_hinge_row',
  'dumbbell_lateral_lunge',
  'dumbbell_lateral_raise',
  'dumbbell_pullover_stretch',
  'dumbbell_rdl',
  'dumbbell_shoulder_press',
  'dumbbell_snatch',
  'dumbbell_split_drop_catches',
  'dumbbell_step_up_to_press',
  'dumbbell_swing',
  'dumbbell_thruster',
  'dynamic_arm_swings',
  'eccentric_landmine_press',
  'elevated_knee_drive_lunge_jump',
  'flying_20_sprint',
  'front_rack_sots_press',
  'glute_bridge',
  'half_kneeling_kb_chops',
  'half_kneeling_rotational_med_ball_slam',
  'hill_sprint',
  'hip_flexion_lift_off',
  'incline_dumbbell_press',
  'jefferson_curl',
  'kettlebell_arm_bar',
  'kettlebell_clean',
  'kettlebell_halo',
  'kettlebell_loaded_cossack_squat',
  'kettlebell_loaded_deep_lunge_rotation',
  'kettlebell_split_drop_catches',
  'kettlebell_swing',
  'kettlebell_windmill',
  'knuckle_rocks',
  'landmine_clean_and_press',
  'landmine_press',
  'landmine_single_leg_squat',
  'landmine_squat_to_press',
  'lateral_hurdle_hop',
  'lateral_skater_hop_to_plate',
  'loaded_atg_split_squat',
  'loaded_cossack_squat',
  'loaded_deep_lunge_rotation',
  'loaded_good_morning',
  'lunge_with_twist',
  'mb_skater_hops',
  'med_ball_chest_pass',
  'med_ball_overhead_throw',
  'med_ball_scoop_toss',
  'medicine_ball_slam',
  'neck_circles',
  'negative_pull_up',
  'overhead_press',
  'overhead_squat_loaded',
  'plank_shoulder_tap',
  'plate_halo',
  'plate_halo_to_press',
  'plate_prone_ytw_raise',
  'plate_swing',
  'plate_swing_on_plate',
  'plate_wrist_rocks',
  'pogos',
  'power_clean',
  'power_snatch',
  'pro_agility_shuttle',
  'prone_hip_internal_rotation',
  'prone_shoulder_lift_off',
  'prone_weighted_shoulder_lift_off',
  'prone_ytw_raise',
  'push_jerk',
  'push_press',
  'push_up_renegade_row',
  'renegade_row',
  'resisted_hip_cars',
  'resisted_sprint',
  'reverse_crunch',
  'rotational_med_ball_slam',
  'rotational_med_ball_throw',
  'rotational_plate_swing',
  'rotational_plate_swing_on_plate',
  'scap_push_up',
  'seated_calf_raise',
  'seated_straight_leg_lift_off',
  'segmental_spinal_roll',
  'shoulder_pass_through',
  'shoulder_tap_push_up',
  'side_lying_hip_abduction',
  'single_arm_dumbbell_clean_and_press',
  'single_arm_dumbbell_curl_to_press',
  'single_arm_stability_row',
  'single_leg_box_jump',
  'single_leg_box_jump_with_knee_drive',
  'single_leg_calf_raise',
  'single_leg_glute_bridge',
  'single_leg_reactive_box_jump',
  'sl_romanian_deadlift',
  'sled_pull',
  'sled_push',
  'sled_rope_pull',
  'sots_press',
  'spiderman_plank',
  'sprint_10m',
  'sprint_10m_flying',
  'sprint_30m',
  'sprint_parachute_run',
  'sprint_start_blocks',
  'squat_jump_to_stick',
  'stair_sprint',
  'standing_banded_hip_abduction',
  'standing_banded_hip_adduction',
  'standing_cable_rotation',
  'standing_hip_abduction',
  'standing_hip_extension',
  'standing_spinal_rotation',
  'stiff_leg_deadlift',
  'sumo_squat',
  'switch_stance_plate_swing',
  't_drill',
  'tall_kneeling_alternating_landmine_press',
  'tempo_hip_cars',
  'thoracic_extension_chair',
  'tibialis_raise',
  'toe_touch_crunch',
  'wall_drill_march',
  'wall_slide',
  'wall_supported_hamstring_curl',
  'weighted_pull_up',
  'weighted_thoracic_extension',
  'wide_grip_push_up')
  and measurement_type <> 'reps';

-- Rest (nicht live, z. B. Prowler Push Sprint): Läufe und Wahl-Übungen zählen als Wdh.
update exercises set measurement_type = 'reps', updated_at = now()
where measurement_type in ('reps_or_duration', 'distance');

alter table exercises drop constraint if exists exercises_measurement_type_check;
alter table exercises add constraint exercises_measurement_type_check
  check (measurement_type in ('reps', 'duration'));

-- Wdh.-Regeln für Cooldown und Mobility (wie Warm-up: 8–10, Sätze wie die Sekunden-Regeln)
insert into dosing_rules (block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds)
select r.block_type, r.goal, r.slot, r.stufe, 'reps', r.sets, 8, 10, null, r.rest_seconds
from dosing_rules r
where r.block_type in ('cooldown', 'mobility') and r.unit = 'seconds'
on conflict on constraint dosing_rules_unique do nothing;

-- Schlitten-Bahnen: 1 Wdh. = 1 Bahn
update exercises
set dosing_override = coalesce(dosing_override, '{}'::jsonb) || '{"max_reps": 1}'::jsonb, updated_at = now()
where slug in ('sled_pull', 'sled_push', 'resisted_sprint')
  and (dosing_override ->> 'max_reps') is distinct from '1';

-- Strecken-Hinweise ohne Maßband, und was eine Wiederholung ist

update exercises
set description_i18n = jsonb_build_object('de', 'Kurzer Maximalsprint zur Entwicklung explosiver Beschleunigung und Antrittsschnelligkeit. Strecke: ca. 10 große Schritte abschreiten und markieren. Ein Lauf ist eine Wiederholung.', 'en', 'Short maximal effort sprint to develop explosive acceleration and first-step quickness. Distance: pace out about 10 big steps and mark it. One run is one rep.'),
    description = 'Short maximal effort sprint to develop explosive acceleration and first-step quickness. Distance: pace out about 10 big steps and mark it. One run is one rep.',
    updated_at = now()
where slug = 'acceleration_sprint_10m'
  and description_i18n ->> 'de' is distinct from 'Kurzer Maximalsprint zur Entwicklung explosiver Beschleunigung und Antrittsschnelligkeit. Strecke: ca. 10 große Schritte abschreiten und markieren. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Ca. 10 große Schritte Anlauf bis zur Startlinie, dann ca. 5 große Schritte bis zum Wendepunkt, 180°-Wende und zurück durch die Startlinie. Standardtest für Richtungswechsel. Ein Durchgang ist eine Wiederholung.', 'en', 'About 10 big steps of run-up to the start line, then about 5 big steps to the turning point, 180° turn and back through the start line. Standard change-of-direction test. One run is one rep.'),
    description = 'About 10 big steps of run-up to the start line, then about 5 big steps to the turning point, 180° turn and back through the start line. Standard change-of-direction test. One run is one rep.',
    updated_at = now()
where slug = 'agility_505'
  and description_i18n ->> 'de' is distinct from 'Ca. 10 große Schritte Anlauf bis zur Startlinie, dann ca. 5 große Schritte bis zum Wendepunkt, 180°-Wende und zurück durch die Startlinie. Standardtest für Richtungswechsel. Ein Durchgang ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Seitlicher Shuffle in der Agilitätsleiter zur Entwicklung von Fußgeschwindigkeit und Koordination. Eine Leiterlänge ist eine Wiederholung.', 'en', 'Lateral shuffle footwork pattern in agility ladder to develop foot speed and coordination. One ladder length is one rep.'),
    description = 'Lateral shuffle footwork pattern in agility ladder to develop foot speed and coordination. One ladder length is one rep.',
    updated_at = now()
where slug = 'agility_ladder_ickey_shuffle'
  and description_i18n ->> 'de' is distinct from 'Seitlicher Shuffle in der Agilitätsleiter zur Entwicklung von Fußgeschwindigkeit und Koordination. Eine Leiterlänge ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Einbeinige Sprünge durch die Agilitätsleiter zur Entwicklung reaktiver Fußkontakte und Balance. Eine Leiterlänge ist eine Wiederholung, die Vorgabe gilt pro Bein.', 'en', 'Unilateral hops through agility ladder to develop reactive foot contact and balance. One ladder length is one rep; the target is per leg.'),
    description = 'Unilateral hops through agility ladder to develop reactive foot contact and balance. One ladder length is one rep; the target is per leg.',
    updated_at = now()
where slug = 'agility_ladder_single_leg_hops'
  and description_i18n ->> 'de' is distinct from 'Einbeinige Sprünge durch die Agilitätsleiter zur Entwicklung reaktiver Fußkontakte und Balance. Eine Leiterlänge ist eine Wiederholung, die Vorgabe gilt pro Bein.';

update exercises
set description_i18n = jsonb_build_object('de', 'Über ca. 60–80 m (etwa ein halbes Fußballfeld) gleichmäßig von ca. 70 % auf 90 % Tempo steigern, locker austrudeln lassen. Die Brücke zwischen Aufwärmen und maximalem Sprinten — nie aus dem kalten Zustand voll beschleunigen. Ein Lauf ist eine Wiederholung.', 'en', 'Build up smoothly from ~70% to 90% speed over about 60–80 m (roughly half a football pitch), then coast out. The bridge between warming up and maximal sprinting — never accelerate fully from cold. One run is one rep.'),
    description = 'Build up smoothly from ~70% to 90% speed over about 60–80 m (roughly half a football pitch), then coast out. The bridge between warming up and maximal sprinting — never accelerate fully from cold. One run is one rep.',
    updated_at = now()
where slug = 'build_up_run'
  and description_i18n ->> 'de' is distinct from 'Über ca. 60–80 m (etwa ein halbes Fußballfeld) gleichmäßig von ca. 70 % auf 90 % Tempo steigern, locker austrudeln lassen. Die Brücke zwischen Aufwärmen und maximalem Sprinten — nie aus dem kalten Zustand voll beschleunigen. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Maximaler Geschwindigkeitssprint mit fliegendem Start zur Entwicklung der Topgeschwindigkeit. Zwei Markierungen: ca. 15–20 große Schritte Anlauf zum Beschleunigen, danach ca. 20 Schritte Vollgas. Ein Lauf ist eine Wiederholung.', 'en', 'Maximal velocity sprint with rolling start to develop top-end running speed. Two markers: about 15–20 big steps to build up speed, then about 20 steps flat out. One run is one rep.'),
    description = 'Maximal velocity sprint with rolling start to develop top-end running speed. Two markers: about 15–20 big steps to build up speed, then about 20 steps flat out. One run is one rep.',
    updated_at = now()
where slug = 'flying_20_sprint'
  and description_i18n ->> 'de' is distinct from 'Maximaler Geschwindigkeitssprint mit fliegendem Start zur Entwicklung der Topgeschwindigkeit. Zwei Markierungen: ca. 15–20 große Schritte Anlauf zum Beschleunigen, danach ca. 20 Schritte Vollgas. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Einen Hügel mit maximaler Absicht hinaufsprinten (spürbare Steigung, ca. 6–10 Sekunden Vollgas), locker zurückgehen. Die Steigung erzwingt Vorlage und kraftvolle Bodenkontakte — maximaler Antritts-Reiz bei geringer Aufprall-Last. Ein Lauf hoch ist eine Wiederholung.', 'en', 'Sprint up a hill with maximal intent (noticeable incline, about 6–10 seconds flat out), walk back down. The incline forces forward lean and powerful ground contacts — a maximal acceleration stimulus with low impact load. One run up is one rep.'),
    description = 'Sprint up a hill with maximal intent (noticeable incline, about 6–10 seconds flat out), walk back down. The incline forces forward lean and powerful ground contacts — a maximal acceleration stimulus with low impact load. One run up is one rep.',
    updated_at = now()
where slug = 'hill_sprint'
  and description_i18n ->> 'de' is distinct from 'Einen Hügel mit maximaler Absicht hinaufsprinten (spürbare Steigung, ca. 6–10 Sekunden Vollgas), locker zurückgehen. Die Steigung erzwingt Vorlage und kraftvolle Bodenkontakte — maximaler Antritts-Reiz bei geringer Aufprall-Last. Ein Lauf hoch ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Leichter Schlitten, so schnell wie möglich über eine Bahnlänge schieben (ohne Bahn ca. 15–20 große Schritte). Hände an den Stangen, Körper tief und nach vorn gelehnt, schnelle, kräftige Schritte auf dem Vorfuß — wie die ersten Meter eines Sprints. Gewicht so wählen, dass du sprintest und nicht schleppst. Eine Bahn ist eine Wiederholung.', 'en', 'Push a light sled as fast as you can for one lane length (without a lane, about 15–20 big steps). Hands on the poles, body low and leaning forward, quick, powerful steps on the balls of your feet — like the first meters of a sprint. Pick a load that lets you sprint, not grind. One lane is one rep.'),
    description = 'Push a light sled as fast as you can for one lane length (without a lane, about 15–20 big steps). Hands on the poles, body low and leaning forward, quick, powerful steps on the balls of your feet — like the first meters of a sprint. Pick a load that lets you sprint, not grind. One lane is one rep.',
    updated_at = now()
where slug = 'resisted_sprint'
  and description_i18n ->> 'de' is distinct from 'Leichter Schlitten, so schnell wie möglich über eine Bahnlänge schieben (ohne Bahn ca. 15–20 große Schritte). Hände an den Stangen, Körper tief und nach vorn gelehnt, schnelle, kräftige Schritte auf dem Vorfuß — wie die ersten Meter eines Sprints. Gewicht so wählen, dass du sprintest und nicht schleppst. Eine Bahn ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Rückwärts gezogener Widerstandsschlitten zur Entwicklung von Hüftbeuger- und Quadrizepskraft. Eine Bahnlänge auf dem Turf, sonst ca. 15–20 große Schritte. Eine Bahn ist eine Wiederholung.', 'en', 'Resisted backward drag to develop hip flexor and quad strength in sport-specific postures. One lane length on the turf, otherwise about 15–20 big steps. One lane is one rep.'),
    description = 'Resisted backward drag to develop hip flexor and quad strength in sport-specific postures. One lane length on the turf, otherwise about 15–20 big steps. One lane is one rep.',
    updated_at = now()
where slug = 'sled_pull'
  and description_i18n ->> 'de' is distinct from 'Rückwärts gezogener Widerstandsschlitten zur Entwicklung von Hüftbeuger- und Quadrizepskraft. Eine Bahnlänge auf dem Turf, sonst ca. 15–20 große Schritte. Eine Bahn ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Explosiver Schlittenstoß zur Entwicklung horizontaler Kraft und sprintspezifischer Beinstreckung. Eine Bahnlänge auf dem Turf, sonst ca. 15–20 große Schritte. Eine Bahn ist eine Wiederholung.', 'en', 'Explosive sled drive to develop horizontal power and sprint-specific leg strength. One lane length on the turf, otherwise about 15–20 big steps. One lane is one rep.'),
    description = 'Explosive sled drive to develop horizontal power and sprint-specific leg strength. One lane length on the turf, otherwise about 15–20 big steps. One lane is one rep.',
    updated_at = now()
where slug = 'sled_push'
  and description_i18n ->> 'de' is distinct from 'Explosiver Schlittenstoß zur Entwicklung horizontaler Kraft und sprintspezifischer Beinstreckung. Eine Bahnlänge auf dem Turf, sonst ca. 15–20 große Schritte. Eine Bahn ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Maximaler Beschleunigungssprint über 10 Meter, ca. 10 große Schritte abschreiten und markieren. Testet explosive Startschnelligkeit. Ein Lauf ist eine Wiederholung.', 'en', 'Maximal acceleration sprint over 10 meters; pace out about 10 big steps and mark it. Tests initial explosive speed. One run is one rep.'),
    description = 'Maximal acceleration sprint over 10 meters; pace out about 10 big steps and mark it. Tests initial explosive speed. One run is one rep.',
    updated_at = now()
where slug = 'sprint_10m'
  and description_i18n ->> 'de' is distinct from 'Maximaler Beschleunigungssprint über 10 Meter, ca. 10 große Schritte abschreiten und markieren. Testet explosive Startschnelligkeit. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', '10-Meter-Sprint mit fliegendem Start. Zwei Markierungen: ca. 15–20 große Schritte Anlauf zum Beschleunigen, danach ca. 10 Schritte Vollgas. Isoliert die reine Topgeschwindigkeit. Ein Lauf ist eine Wiederholung.', 'en', '10m sprint with rolling start. Two markers: about 15–20 big steps to build up speed, then about 10 steps flat out. Isolates pure top speed. One run is one rep.'),
    description = '10m sprint with rolling start. Two markers: about 15–20 big steps to build up speed, then about 10 steps flat out. Isolates pure top speed. One run is one rep.',
    updated_at = now()
where slug = 'sprint_10m_flying'
  and description_i18n ->> 'de' is distinct from '10-Meter-Sprint mit fliegendem Start. Zwei Markierungen: ca. 15–20 große Schritte Anlauf zum Beschleunigen, danach ca. 10 Schritte Vollgas. Isoliert die reine Topgeschwindigkeit. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Maximaler Sprint über 30 Meter, ca. 30 große Schritte abschreiten und markieren. Testet Beschleunigung und Topspeedentwicklung. Ein Lauf ist eine Wiederholung.', 'en', 'Maximal sprint over 30 meters; pace out about 30 big steps and mark it. Tests acceleration and top speed development. One run is one rep.'),
    description = 'Maximal sprint over 30 meters; pace out about 30 big steps and mark it. Tests acceleration and top speed development. One run is one rep.',
    updated_at = now()
where slug = 'sprint_30m'
  and description_i18n ->> 'de' is distinct from 'Maximaler Sprint über 30 Meter, ca. 30 große Schritte abschreiten und markieren. Testet Beschleunigung und Topspeedentwicklung. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Sprint mit Bremsschirm zur Entwicklung horizontaler Kraft bei hoher Geschwindigkeit. Ca. 20–30 m: laufen, bis der Schirm voll offen ist, dann noch ca. 3 Sekunden weiter. Ein Lauf ist eine Wiederholung.', 'en', 'Sprint with drag parachute to develop sprint-specific horizontal force at high velocity. About 20–30 m: run until the chute is fully open, then keep going for about 3 more seconds. One run is one rep.'),
    description = 'Sprint with drag parachute to develop sprint-specific horizontal force at high velocity. About 20–30 m: run until the chute is fully open, then keep going for about 3 more seconds. One run is one rep.',
    updated_at = now()
where slug = 'sprint_parachute_run'
  and description_i18n ->> 'de' is distinct from 'Sprint mit Bremsschirm zur Entwicklung horizontaler Kraft bei hoher Geschwindigkeit. Ca. 20–30 m: laufen, bis der Schirm voll offen ist, dann noch ca. 3 Sekunden weiter. Ein Lauf ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Startblockstart zur Entwicklung explosiver Anfangsbeschleunigung und Antriebsphasenmechanik. Nur die Startphase: ca. 10–15 große Schritte Vollgas, dann auslaufen. Ein Start ist eine Wiederholung.', 'en', 'Race start using starting blocks to develop explosive initial acceleration and drive phase mechanics. Start phase only: about 10–15 big steps flat out, then run it out. One start is one rep.'),
    description = 'Race start using starting blocks to develop explosive initial acceleration and drive phase mechanics. Start phase only: about 10–15 big steps flat out, then run it out. One start is one rep.',
    updated_at = now()
where slug = 'sprint_start_blocks'
  and description_i18n ->> 'de' is distinct from 'Startblockstart zur Entwicklung explosiver Anfangsbeschleunigung und Antriebsphasenmechanik. Nur die Startphase: ca. 10–15 große Schritte Vollgas, dann auslaufen. Ein Start ist eine Wiederholung.';

update exercises
set description_i18n = jsonb_build_object('de', 'Explosiver Treppensprint zur Entwicklung von Unterkörperkraft und kardiovaskulärer Kapazität. Längere Treppe mit mindestens ca. 20–30 Stufen, damit du ein paar Sekunden im Sprint bist. Jede oder jede zweite Stufe nehmen, runter gehen. Ein Lauf hoch ist eine Wiederholung.', 'en', 'Explosive stair climbing sprint to develop lower body power and cardiovascular capacity. Use a longer staircase with at least about 20–30 steps so you sprint for a few seconds. Take every step or every other step, walk back down. One run up is one rep.'),
    description = 'Explosive stair climbing sprint to develop lower body power and cardiovascular capacity. Use a longer staircase with at least about 20–30 steps so you sprint for a few seconds. Take every step or every other step, walk back down. One run up is one rep.',
    updated_at = now()
where slug = 'stair_sprint'
  and description_i18n ->> 'de' is distinct from 'Explosiver Treppensprint zur Entwicklung von Unterkörperkraft und kardiovaskulärer Kapazität. Längere Treppe mit mindestens ca. 20–30 Stufen, damit du ein paar Sekunden im Sprint bist. Jede oder jede zweite Stufe nehmen, runter gehen. Ein Lauf hoch ist eine Wiederholung.';

commit;
