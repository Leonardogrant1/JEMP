-- Dreh 20.12. (Gym: Knie-Stabilität nach Referenz-Reel). 5 neu:
--   banded_leg_kick                          — Band am Knöchel, hinten befestigt, Unterschenkel nach vorn strecken
--   banded_forward_knee_glide                — Band knapp unter dem Knie, hinten befestigt, Knie über die Zehen schieben
--   tke_reverse_lunge                        — Reverse Lunge, Band knapp unter dem vorderen Knie, vorn befestigt
--   terminal_knee_extension                  — Band knapp unter dem Knie, vorn befestigt, Knie voll durchstrecken
--   weighted_seated_foam_roll_tibialis_raise — sitzend, Ferse auf der Faszienrolle, Kettlebell über dem Fuß
-- Karte „reverse TKE“ = terminal_knee_extension (Leonardo 20.12.; Slug stand bisher nur in der
-- Mess-Seed-Liste 20260505140000, als Übung gab es sie nie).
-- Stabilisationsübungen (Leonardo): Fokus Knie, accessory; die Band-Übungen ohne Lunge zusätzlich
-- als Aktivierung im Warm-up. Kein Kraftplatz.
--
-- Generator-Spalten stehen hier explizit, die Vorlage liefert nur Kategorie und dominant_region.
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int,
  body_region text, movement_pattern text, strength_pattern text, laterality text, movement_type text,
  measurement_type text, roles text[], image_group text, family text, blocks text[], environments text[],
  descr jsonb, steps jsonb) on commit drop;

insert into new_ex values
  ('banded_leg_kick', 'leg_extension', 'Banded Leg Kick', 1, 3,
   'quad', 'legs', null, 'unilateral', 'sagittal', 'reps',
   array['accessory', 'aktivierung'], 'squat_patterns', 'terminal_knee_extension',
   array['warmup', 'accessory'], array['gym', 'home'],
   '{"de": "Ein Band um den Knöchel, hinter dir befestigt. Den Unterschenkel gegen das Band nach vorn kicken, bis das Knie gerade ist, dann kontrolliert zurück in die Beugung. Stärkt den vorderen Oberschenkel bis in die volle Streckung. Der Oberschenkel bleibt ruhig, nur das Knie bewegt sich. Die Vorgabe gilt pro Seite.", "en": "A band around your ankle, anchored behind you. Kick your lower leg forward against the band until the knee is straight, then bend back under control. Strengthens the quads all the way into full extension. Your thigh stays still; only the knee moves. The target is per side."}',
   '{"de": ["Ein Band um den Knöchel legen, das andere Ende hinter dir auf Knöchelhöhe befestigen.", "Seitlich an der Wand oder am Rack abstützen, die andere Hand an die Hüfte.", "Das Knie leicht beugen, sodass das Band den Fuß nach hinten zieht.", "Den Unterschenkel gegen das Band nach vorn kicken, bis das Knie gerade ist.", "Kontrolliert zurück in die Beugung.", "Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Loop a band around your ankle and anchor the other end behind you at ankle height.", "Hold on to a wall or rack at your side, other hand on your hip.", "Bend the knee slightly so the band pulls your foot back.", "Kick your lower leg forward against the band until the knee is straight.", "Bend back under control.", "Do all reps on one side, then switch."]}'),
  ('banded_forward_knee_glide', 'leg_extension', 'Banded Forward Knee Glide', 1, 3,
   'quad', 'legs', null, 'unilateral', 'sagittal', 'reps',
   array['accessory', 'aktivierung'], 'squat_patterns', null,
   array['warmup', 'accessory'], array['gym', 'home'],
   '{"de": "Ein Band knapp unter dem Knie, hinter dir befestigt. Das Knie gegen den Zug über die Zehen nach vorn schieben. Stärkt die Kniekontrolle vor den Zehen und verbessert die Beweglichkeit im Sprunggelenk. Die Ferse bleibt am Boden. Die Vorgabe gilt pro Seite.", "en": "A band just below your knee, anchored behind you. Push your knee forward over your toes against the pull. Builds knee control in front of the toes and improves ankle mobility. Your heel stays on the floor. The target is per side."}',
   '{"de": ["Ein Band knapp unter dem Knie anlegen, das andere Ende hinter dir auf Kniehöhe befestigen.", "So weit nach vorn gehen, dass das Band schon Spannung hat. Das Bein ist gestreckt, eine Hand an die Hüfte oder an die Wand.", "Das Knie langsam gegen das Band über die Zehen nach vorn schieben.", "Die Ferse bleibt flach am Boden.", "Vorn kurz halten.", "Kontrolliert zurück, bis das Bein gestreckt ist. Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Place a band just below your knee and anchor the other end behind you at knee height.", "Step forward until the band has tension. Your leg is straight, one hand on your hip or the wall.", "Slowly push your knee forward over your toes against the band.", "Keep your heel flat on the floor.", "Hold briefly at the front.", "Return under control until your leg is straight. Do all reps on one side, then switch."]}'),
  ('tke_reverse_lunge', 'reverse_lunge', 'Banded TKE Reverse Lunge', 10, 4,
   'quad', 'legs', 'knee_dominant', 'unilateral', 'sagittal', 'reps',
   array['accessory'], 'squat_patterns', 'reverse_lunge',
   array['accessory'], array['gym', 'home'],
   '{"de": "Reverse Lunge mit einem Band knapp unter dem vorderen Knie, das vor dir befestigt ist und das Knie nach vorn zieht. Beim Absenken das Knie stabil halten, beim Aufstehen gegen den Zug voll durchstrecken. Trainiert den vorderen Oberschenkel bis in die volle Streckung und die Kniekontrolle. Die Vorgabe gilt pro Seite.", "en": "A reverse lunge with a band just below your front knee, anchored in front of you and pulling the knee forward. Keep the knee stable as you lower and lock it out against the pull as you stand. Trains the quads into full extension and knee control. The target is per side."}',
   '{"de": ["Ein Band knapp unter dem Knie des Standbeins anlegen, das andere Ende vor dir auf Kniehöhe befestigen.", "So weit zurückgehen, dass das Band schon Spannung hat. Aufrecht stehen, das Knie gestreckt.", "Mit dem anderen Bein einen großen Schritt nach hinten machen.", "Das hintere Knie kontrolliert Richtung Boden senken, das vordere Knie nicht vom Band nach innen oder vorn ziehen lassen.", "Über das vordere Bein aufstehen und das Knie oben gegen das Band voll durchstrecken.", "Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Place a band just below the knee of your standing leg and anchor the other end in front of you at knee height.", "Step back until the band has tension. Stand tall, knee straight.", "Take a big step back with your other leg.", "Lower your rear knee towards the floor under control; don''t let the band pull your front knee in or forward.", "Drive up through your front leg and lock the knee out against the band at the top.", "Do all reps on one side, then switch."]}'),
  ('terminal_knee_extension', 'leg_extension', 'Terminal Knee Extension', 1, 2,
   'quad', 'legs', null, 'unilateral', 'sagittal', 'reps',
   array['accessory', 'aktivierung'], 'squat_patterns', null,
   array['warmup', 'accessory'], array['gym', 'home'],
   '{"de": "Ein Band knapp unter dem Knie, vor dir befestigt. Zwischen leicht gebeugtem und voll gestrecktem Knie wechseln. Stärkt den inneren vorderen Oberschenkel in der letzten Streckphase und stabilisiert das Knie. Die Vorgabe gilt pro Seite.", "en": "A band just below your knee, anchored in front of you. Move between a slightly bent and a fully straight knee. Strengthens the inner quad in the last part of extension and stabilises the knee. The target is per side."}',
   '{"de": ["Ein Band knapp unter dem Knie anlegen, das andere Ende vor dir auf Kniehöhe befestigen.", "So weit weg stellen, dass das Band schon Spannung hat.", "Das Knie leicht beugen, die Ferse darf dabei leicht abheben.", "Das Knie gegen das Band voll durchstrecken und den Oberschenkel anspannen.", "Oben kurz halten.", "Kontrolliert zurück. Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Place a band just below your knee and anchor the other end in front of you at knee height.", "Step away until the band has tension.", "Bend the knee slightly; your heel may lift a little.", "Straighten the knee fully against the band and squeeze your thigh.", "Hold briefly at the top.", "Return under control. Do all reps on one side, then switch."]}'),
  ('weighted_seated_foam_roll_tibialis_raise', 'kettlebell_tibialis_raise', 'Weighted Seated Foam Roll Tibialis Raise', 20, 5,
   'calf', 'legs', null, 'unilateral', 'sagittal', 'reps',
   array['accessory'], 'mobility', 'tibialis_raise',
   array['accessory'], array['gym', 'home'],
   '{"de": "Auf einer Box sitzen, die Ferse liegt auf einer Faszienrolle, eine Kettlebell hängt über dem Fußrücken. Die Fußspitze Richtung Schienbein ziehen. Durch die Rolle hängt der Fuß frei und der Bewegungsumfang ist größer als am Boden. Stärkt den Schienbeinmuskel als Schutz vor Schienbeinproblemen beim Sprinten und Springen. Die Vorgabe gilt pro Seite.", "en": "Sit on a box with your heel on a foam roller and a kettlebell hanging over the top of your foot. Pull your toes towards your shin. The roller lets the foot hang free, so the range is bigger than on the floor. Strengthens the shin muscle to protect against shin problems in sprinting and jumping. The target is per side."}',
   '{"de": ["Auf eine Box setzen, die Beine nach vorn strecken.", "Die Ferse auf eine Faszienrolle legen, sodass der Fuß frei hängt.", "Eine Kettlebell mit dem Griff über den Fußrücken hängen.", "Die Fußspitze so weit wie möglich Richtung Schienbein ziehen.", "Oben kurz halten.", "Langsam ablassen, bis die Fußspitze ganz nach unten zeigt. Alle Wiederholungen auf einer Seite, dann wechseln."], "en": ["Sit on a box with your legs stretched out in front.", "Rest your heel on a foam roller so the foot hangs free.", "Hang a kettlebell by its handle over the top of your foot.", "Pull your toes as far as you can towards your shin.", "Hold briefly at the top.", "Lower slowly until your toes point all the way down. Do all reps on one side, then switch."]}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, roles, heavy_ok, power_type,
  focus, description, description_i18n, steps_i18n)
select n.name, n.slug, k.category_id, n.body_region::body_region, k.dominant_region, n.movement_pattern::movement_pattern,
  n.strength_pattern::strength_pattern, null, null, n.min_level, 100, n.intensity, 'dynamic', null,
  n.measurement_type, n.laterality::laterality, n.movement_type::movement_type, false,
  null, null, null, null,
  null, false, n.image_group::exercise_image_group, n.family, null, n.roles::exercise_role[], false, null,
  'knie', n.descr ->> 'en', n.descr, n.steps
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Equipment mit Gruppen: gleiche Gruppe = Alternativen, verschiedene Gruppen = alle nötig.
insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, v.grp
from (values
  ('banded_leg_kick', 'long_band', 1),
  ('banded_forward_knee_glide', 'long_band', 1),
  ('tke_reverse_lunge', 'long_band', 1),
  ('terminal_knee_extension', 'long_band', 1),
  ('weighted_seated_foam_roll_tibialis_raise', 'kettlebell', 1),
  ('weighted_seated_foam_roll_tibialis_raise', 'foam_roller', 2),
  ('weighted_seated_foam_roll_tibialis_raise', 'plyo_box', 3),
  ('weighted_seated_foam_roll_tibialis_raise', 'bench', 3),
  ('weighted_seated_foam_roll_tibialis_raise', 'elevation', 3)
) as v(slug, equipment, grp)
join exercises e on e.slug = v.slug
join equipments q on q.slug = v.equipment
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

insert into exercise_environments (exercise_id, environment_id)
select e.id, v.id
from new_ex n
join exercises e on e.slug = n.slug
join environments v on v.slug = any(n.environments)
where not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = v.id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, t.id
from new_ex n
join exercises e on e.slug = n.slug
join block_types t on t.slug = any(n.blocks)
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = t.id);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from (values
  ('banded_leg_kick', 'knee_extension_loaded'),
  ('terminal_knee_extension', 'knee_extension_loaded'),
  ('tke_reverse_lunge', 'knee_extension_loaded'),
  ('tke_reverse_lunge', 'hip_flexion_loaded_deep')
) as v(slug, tag)
join exercises e on e.slug = v.slug
join contraindication_tags t on t.slug = v.tag
where not exists (
  select 1 from exercise_contraindications x
  where x.exercise_id = e.id and x.contraindication_tag_id = t.id);

insert into exercise_regions (exercise_id, region, role)
select e.id, v.region::body_region, v.role::exercise_region_role
from (values
  ('banded_leg_kick', 'quad', 'primary'), ('banded_leg_kick', 'knee', 'secondary'),
  ('banded_forward_knee_glide', 'quad', 'primary'), ('banded_forward_knee_glide', 'ankle', 'secondary'),
  ('tke_reverse_lunge', 'quad', 'primary'), ('tke_reverse_lunge', 'glute', 'secondary'),
  ('terminal_knee_extension', 'quad', 'primary'), ('terminal_knee_extension', 'knee', 'secondary'),
  ('weighted_seated_foam_roll_tibialis_raise', 'calf', 'primary'),
  ('weighted_seated_foam_roll_tibialis_raise', 'ankle', 'secondary')
) as v(slug, region, role)
join exercises e on e.slug = v.slug
where not exists (select 1 from exercise_regions x where x.exercise_id = e.id and x.region = v.region::body_region);

commit;
