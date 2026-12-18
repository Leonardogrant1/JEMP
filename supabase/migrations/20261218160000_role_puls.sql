-- Warm-up nach Phasen (18.12., Prüfpunkt 1): neue Rolle „puls“ für die erste
-- Phase (Puls hoch, 2–3 min). Eigene Migration: ein neuer Enum-Wert ist erst
-- nach dem Commit benutzbar.
alter type exercise_role add value if not exists 'puls';
