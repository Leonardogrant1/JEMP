-- Dosierung für Halteübungen außerhalb des Core-Blocks (15.12.): isometric_type = 'yielding' sucht den
-- Slot isometric_yielding, Regeln gab es aber nur im Core-Block. Ohne Regel wirft prepare-v2 die Übung
-- aus dem Pool — Copenhagen Plank, Short-Lever Copenhagen, Short Foot Hold, Standing Knee Raise Hold
-- (accessory) und Wall Sit (lower_strength) wurden so seit Anfang Dezember nicht mehr eingeplant.
-- Stufen-Rampe wie accessory/default (seconds); Halten je Seite, darum etwas mehr Pause.

insert into dosing_rules (block_type, goal, slot, stufe, unit, sets, seconds, rest_seconds) values
  ('accessory',      null, 'isometric_yielding', 1, 'seconds', 2, 20, 45),
  ('accessory',      null, 'isometric_yielding', 2, 'seconds', 3, 30, 45),
  ('accessory',      null, 'isometric_yielding', 3, 'seconds', 3, 30, 45),
  ('lower_strength', null, 'isometric_yielding', 1, 'seconds', 3, 30, 60),
  ('lower_strength', null, 'isometric_yielding', 2, 'seconds', 3, 40, 60),
  ('lower_strength', null, 'isometric_yielding', 3, 'seconds', 4, 45, 60)
on conflict on constraint dosing_rules_unique do nothing;
