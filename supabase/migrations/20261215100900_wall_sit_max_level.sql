-- Wall Sit nur bis Level 30 als Squat-Variante im Kraftblock (Leonardo 15.12.): seit der
-- isometric_yielding-Regel (20261215100800) wäre sie für jedes Level auf normalen/leichten Plätzen
-- wählbar. Darüber bleibt sie Warm-up/Cool-down (max_level gilt dort nicht).

update exercises set max_level = 30, updated_at = now()
where slug = 'wall_sit' and max_level > 30;
