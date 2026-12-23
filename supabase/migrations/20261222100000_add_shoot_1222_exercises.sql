-- Dreh 22.12. (Outdoor). 5 neu, Rest des Drehs sind Bestandsübungen (nur Video):
--   cone_drill_45                — Hütchen im Zickzack, an jedem Hütchen Richtung wechseln (COD, Vorlage t_drill)
--   diamond_drill                — 4 Hütchen als Raute, vorwärts/seitlich/rückwärts (COD, Vorlage t_drill)
--   forward_lateral_hurdle_drill — 2 Hürden rechtwinklig, einbeinig vor+zurück, seitlich+zurück, Lateral Jump, anderes Bein
--   single_leg_hurdle_box_drill  — 4 Hürden als Quadrat, einbeinig aus der Mitte über jede Hürde und zurück
--   lateral_hurdle_jump_drive    — großer seitlicher Sprung (Skater) an der Hürdenreihe, schnelle Seitschritte zurück, kein Antreten
--   lateral_hurdle_step_over     — seitlich mit hohem Knie über eine Reihe Mini-Hürden steigen, hin und zurück (Karte „Lateral Hurdles“;
--                                  KEIN Hop, daher nicht lateral_hurdle_hop; Aufwärm-/Koordinationsdrill, Vorlage carioca)
-- Beschreibungen nach Leonardo 22.12. (Notion-Drehliste).
-- Alle Felder ohne eigenen Wert kommen von der Vorlage (src). Hütchen kein Pflicht-Equipment (wie t_drill).
--
-- Ohne Video/Thumbnail. Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

create temp table new_ex (slug text, src text, name text, min_level int, intensity int,
  laterality text, movement_type text, image_group text, plyo_direction text,
  equipment text[], descr jsonb, steps jsonb) on commit drop;

insert into new_ex values
  ('cone_drill_45', 't_drill', '45° Cone Drill', 20, 8,
   'bilateral', 'frontal', null, null, array[]::text[],
   '{"de": "Richtungswechsel-Drill mit Hütchen im Zickzack. Du sprintest schräg nach vorn von Hütchen zu Hütchen und wechselst an jedem Hütchen schnell die Richtung. Trainiert Abbremsen, Antritt und schnelle Richtungswechsel, wie sie in Spielsportarten ständig vorkommen. Statt Hütchen gehen auch andere Markierungen. Eine Wiederholung ist ein Durchgang bis zum letzten Hütchen.", "en": "A change-of-direction drill with cones set in a zigzag. You sprint diagonally forward from cone to cone and change direction quickly at each one. Trains braking, acceleration and quick cuts like the ones you make all the time in team sports. Any other markers work instead of cones. One rep is one run to the last cone."}',
   '{"de": ["5–6 Hütchen im Zickzack aufstellen, abwechselnd links und rechts versetzt, je etwa 3–5 m auseinander.", "Am ersten Hütchen in tiefer Athletenposition starten.", "Schräg nach vorn zum nächsten Hütchen sprinten.", "Kurz vor dem Hütchen mit kleinen Schritten abbremsen, tief gehen und mit dem äußeren Bein abdrücken.", "Sofort in die andere Richtung zum nächsten Hütchen antreten.", "So bis zum letzten Hütchen, dann locker zurückgehen."], "en": ["Set 5–6 cones in a zigzag, alternating left and right, about 3–5 m apart.", "Start at the first cone in a low athletic stance.", "Sprint diagonally forward to the next cone.", "Just before the cone, brake with short steps, sink low and push off the outside leg.", "Drive off straight away in the other direction to the next cone.", "Continue to the last cone, then walk back."]}'),
  ('diamond_drill', 't_drill', 'Diamond Drill', 30, 8,
   'bilateral', 'frontal', null, null, array[]::text[],
   '{"de": "Richtungswechsel-Drill um 4 Hütchen, die als Raute stehen. Du läufst einmal um die Raute und wechselst dabei zwischen vorwärts, seitlich und rückwärts, der Blick bleibt nach vorn. Trainiert schnelle Richtungswechsel und Fußarbeit in alle Richtungen. Statt Hütchen gehen auch andere Markierungen. Eine Wiederholung ist eine Runde um die Raute.", "en": "A change-of-direction drill around 4 cones set out as a diamond. You run one lap around the diamond, switching between running forwards, shuffling sideways and backpedalling while you keep facing forward. Trains quick changes of direction and footwork in every direction. Any other markers work instead of cones. One rep is one lap of the diamond."}',
   '{"de": ["4 Hütchen als Raute aufstellen, je etwa 4–5 m auseinander.", "Am unteren Hütchen in tiefer Athletenposition starten, Blick nach vorn.", "Zu Hütchen vor dir vorwärts sprinten, zu Hütchen neben dir seitlich shuffeln, zu Hütchen hinter dir rückwärts laufen.", "An jedem Hütchen kurz abbremsen, tief bleiben und schnell in die neue Richtung abdrücken.", "Die Füße beim Shuffeln nicht kreuzen, der Blick bleibt die ganze Zeit nach vorn.", "Nach einer Runde wieder am unteren Hütchen ankommen. Beim nächsten Durchgang die Richtung wechseln."], "en": ["Set 4 cones out as a diamond, about 4–5 m apart.", "Start at the bottom cone in a low athletic stance, facing forward.", "Sprint forwards to cones in front of you, shuffle sideways to cones beside you and backpedal to cones behind you.", "At each cone, brake briefly, stay low and push off quickly in the new direction.", "Don''t cross your feet when shuffling; keep facing forward the whole time.", "Finish the lap back at the bottom cone. Go the other way round on the next run."]}'),
  ('forward_lateral_hurdle_drill', 'agility_ladder_single_leg_hops', 'Forward-Lateral Hurdle Drill', 45, 6,
   'alternating', 'frontal', 'hurdle_hops', 'lateral', array['mini_hurdles'],
   '{"de": "Einbeiniger Sprung-Drill über zwei Mini-Hürden, die rechtwinklig stehen: eine vor dir, eine neben dir. Auf einem Bein springst du über die vordere Hürde und zurück, dann über die seitliche und zurück. Danach springst du seitlich auf die andere Seite und machst dasselbe mit dem anderen Bein. Trainiert schnelle, stabile Landungen auf einem Bein und die Sprunggelenke in alle Richtungen. Eine Wiederholung ist ein Durchgang mit beiden Beinen.", "en": "A single-leg hopping drill over two mini hurdles set at a right angle: one in front of you, one beside you. On one leg you hop over the front hurdle and back, then over the side hurdle and back. Then you jump sideways to the other side and do the same on the other leg. Trains quick, stable single-leg landings and ankle control in every direction. One rep is one round on both legs."}',
   '{"de": ["Zwei Mini-Hürden rechtwinklig aufstellen: eine vorn, eine seitlich.", "Rechts neben der Ecke stehen, auf dem rechten Bein.", "Einbeinig über die vordere Hürde springen und gleich wieder zurück.", "Einbeinig seitlich über die seitliche Hürde springen und zurück.", "Mit einem seitlichen Sprung auf die andere Seite wechseln.", "Dasselbe mit dem linken Bein. Kurzer Bodenkontakt, leise landen, Knie über dem Fuß."], "en": ["Set two mini hurdles at a right angle: one in front, one to the side.", "Stand to the right of the corner on your right leg.", "Hop over the front hurdle on one leg and straight back.", "Hop sideways over the side hurdle and back.", "Jump sideways to switch to the other side.", "Repeat on your left leg. Keep ground contact short, land softly, knee over the foot."]}'),
  ('single_leg_hurdle_box_drill', 'agility_ladder_single_leg_hops', 'Single-Leg Hurdle Box Drill', 50, 7,
   'unilateral', 'frontal', 'hurdle_hops', 'lateral', array['mini_hurdles'],
   '{"de": "Einbeiniger Sprung-Drill in einem Quadrat aus 4 Mini-Hürden. Aus der Mitte springst du auf einem Bein über jede Hürde und wieder zurück: vorwärts, seitlich, rückwärts und zur anderen Seite. Trainiert schnelle, stabile Landungen auf einem Bein und die Sprunggelenke in alle Richtungen. Die Vorgabe gilt pro Seite.", "en": "A single-leg hopping drill inside a square of 4 mini hurdles. From the middle you hop over each hurdle on one leg and back again: forwards, sideways, backwards and to the other side. Trains quick, stable single-leg landings and ankle control in every direction. The target is per side."}',
   '{"de": ["4 Mini-Hürden als Quadrat aufstellen, so dass du in der Mitte stehen kannst.", "In die Mitte stellen und auf ein Bein gehen.", "Einbeinig über die vordere Hürde springen und zurück in die Mitte.", "Dann über die seitliche, die hintere und die andere seitliche Hürde, jeweils zurück in die Mitte.", "Kurzer Bodenkontakt, leise landen, Knie über dem Fuß, das andere Bein berührt den Boden nicht.", "Alle Wiederholungen auf einem Bein, dann wechseln."], "en": ["Set 4 mini hurdles out as a square big enough to stand in.", "Stand in the middle on one leg.", "Hop over the front hurdle on one leg and back to the middle.", "Then over the side, back and other side hurdle, each time back to the middle.", "Keep ground contact short, land softly, knee over the foot; your other foot never touches down.", "Do all reps on one leg, then switch."]}'),
  ('lateral_hurdle_jump_drive', 'lateral_bounds', 'Lateral Hurdle Jump Drive', 30, 7,
   'alternating', 'frontal', 'horizontal_jumps', 'lateral', array['mini_hurdles'],
   '{"de": "Explosiver Seitsprung an einer Reihe Mini-Hürden. Du springst mit einem großen Satz zur Seite, wie ein Eisschnellläufer, landest stabil und kommst mit schnellen Seitschritten zurück zum Start. Trainiert seitliche Sprungkraft, Abbremsen und schnelle Füße. Die Vorgabe gilt pro Seite.", "en": "An explosive sideways jump along a row of mini hurdles. You bound far to the side like a speed skater, land under control and come back to the start with quick side steps. Trains lateral power, braking and quick feet. The target is per side."}',
   '{"de": ["3 Mini-Hürden in einer Reihe aufstellen, etwa einen Schritt auseinander.", "Seitlich am Anfang der Reihe stehen, leicht in die Knie gehen.", "Mit dem äußeren Bein kräftig abdrücken und mit einem großen Satz zur Seite springen.", "Auf dem anderen Bein landen, abfangen und kurz stabil stehen.", "Mit schnellen, kurzen Seitschritten zurück zum Start.", "Alle Wiederholungen in eine Richtung, dann die Seite wechseln."], "en": ["Set 3 mini hurdles in a row, about a step apart.", "Stand side-on at the start of the row with your knees slightly bent.", "Push hard off your outside leg and bound far to the side.", "Land on the other leg, absorb it and hold steady for a moment.", "Come back to the start with quick, short side steps.", "Do all reps in one direction, then switch sides."]}'),
  ('lateral_hurdle_step_over', 'carioca', 'Lateral Hurdle Step-Over', 1, 4,
   'alternating', 'frontal', null, null, array['mini_hurdles'],
   '{"de": "Seitliches Übersteigen einer Reihe Mini-Hürden. Du gehst seitlich an der Reihe entlang und steigst mit hohem Knie über jede Hürde, erst in die eine Richtung, dann zurück. Kein Sprung, sondern zügige, saubere Schritte. Mobilisiert die Hüfte, aktiviert die Hüftbeuger und schult Koordination und Fußarbeit. Gut zum Aufwärmen.", "en": "Stepping sideways over a row of mini hurdles. You move along the row side-on and step over each hurdle with a high knee, first one way, then back. No jumping, just quick, clean steps. Mobilises the hips, activates the hip flexors and trains coordination and footwork. Great as a warm-up."}',
   '{"de": ["4–6 Mini-Hürden in einer Reihe aufstellen, etwa einen Schritt auseinander.", "Seitlich neben die erste Hürde stellen, aufrecht, Rumpf leicht angespannt.", "Das vordere Knie hoch anheben und seitlich über die Hürde steigen.", "Das hintere Bein mit hohem Knie nachziehen, ohne die Hürde zu berühren.", "Zügig Hürde für Hürde weiter, auf den Fußballen bleiben, die Arme schwingen mit.", "Am Ende der Reihe ohne Pause zurück, das andere Bein führt."], "en": ["Set 4–6 mini hurdles in a row, about a step apart.", "Stand side-on next to the first hurdle, tall with your core lightly braced.", "Lift your lead knee high and step sideways over the hurdle.", "Bring your trailing leg over with a high knee without touching the hurdle.", "Keep moving briskly hurdle by hurdle, stay on the balls of your feet, arms swinging along.", "At the end of the row come straight back with the other leg leading."]}');

insert into exercises (name, slug, category_id, body_region, dominant_region, movement_pattern, strength_pattern,
  covered_patterns, core_type, min_level, max_level, intensity_score, exercise_type, mobility_type,
  measurement_type, laterality, movement_type, is_explosive, isometric_type, plyo_type, plyo_slot, plyo_direction,
  sprint_type, is_sport_specific, image_group, family, dosing_override, roles, heavy_ok, power_type,
  focus, crosses_feet, fight_stance, description, description_i18n, steps_i18n)
select n.name, n.slug, k.category_id, k.body_region, k.dominant_region, k.movement_pattern, k.strength_pattern,
  k.covered_patterns, k.core_type, n.min_level, k.max_level, n.intensity, k.exercise_type, k.mobility_type,
  k.measurement_type, n.laterality::laterality, n.movement_type::movement_type, k.is_explosive, k.isometric_type,
  k.plyo_type, k.plyo_slot, coalesce(n.plyo_direction::plyo_direction, k.plyo_direction),
  k.sprint_type, k.is_sport_specific, coalesce(n.image_group::exercise_image_group, k.image_group), null, null,
  k.roles, k.heavy_ok, k.power_type, k.focus, false, false, n.descr ->> 'en', n.descr, n.steps
from new_ex n
join exercises k on k.slug = n.src
where not exists (select 1 from exercises e where e.slug = n.slug);

-- Umgebungen, Blöcke, Kontraindikationen, Regionen von der Vorlage.
insert into exercise_environments (exercise_id, environment_id)
select e.id, x.environment_id
from new_ex n join exercises e on e.slug = n.slug join exercises k on k.slug = n.src
join exercise_environments x on x.exercise_id = k.id
where not exists (select 1 from exercise_environments y where y.exercise_id = e.id and y.environment_id = x.environment_id);

insert into exercise_blocks (exercise_id, block_type_id)
select e.id, x.block_type_id
from new_ex n join exercises e on e.slug = n.slug join exercises k on k.slug = n.src
join exercise_blocks x on x.exercise_id = k.id
where not exists (select 1 from exercise_blocks y where y.exercise_id = e.id and y.block_type_id = x.block_type_id);

insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, x.contraindication_tag_id
from new_ex n join exercises e on e.slug = n.slug join exercises k on k.slug = n.src
join exercise_contraindications x on x.exercise_id = k.id
where not exists (select 1 from exercise_contraindications y
  where y.exercise_id = e.id and y.contraindication_tag_id = x.contraindication_tag_id);

-- Seitliche Sprünge/Cuts belasten das Sprunggelenk seitlich, Sprünge die Landung.
insert into exercise_contraindications (exercise_id, contraindication_tag_id)
select e.id, t.id
from (values
  ('forward_lateral_hurdle_drill', 'ankle_lateral_stress'),
  ('single_leg_hurdle_box_drill', 'ankle_lateral_stress')
) as v(slug, tag)
join exercises e on e.slug = v.slug
join contraindication_tags t on t.slug = v.tag
where not exists (select 1 from exercise_contraindications y where y.exercise_id = e.id and y.contraindication_tag_id = t.id);

insert into exercise_regions (exercise_id, region, role)
select e.id, x.region, x.role
from new_ex n join exercises e on e.slug = n.slug join exercises k on k.slug = n.src
join exercise_regions x on x.exercise_id = k.id
where not exists (select 1 from exercise_regions y where y.exercise_id = e.id and y.region = x.region);

insert into exercise_equipments (exercise_id, equipment_id, requirement_group)
select e.id, q.id, 1
from new_ex n join exercises e on e.slug = n.slug
join equipments q on q.slug = any(n.equipment)
where not exists (select 1 from exercise_equipments y where y.exercise_id = e.id and y.equipment_id = q.id);

commit;
