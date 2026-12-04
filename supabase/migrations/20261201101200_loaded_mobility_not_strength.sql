-- Loaded Mobility ist keine Kraftübung (Leonardo, 02.12.).
--
-- loaded_cossack_squat und loaded_atg_split_squat trugen das Kraftmuster
-- knee_dominant und landeten dadurch zusätzlich im Kraftblock — im Testplan
-- stand der Loaded Cossack Squat mittwochs als Kraftübung und samstags in der
-- Mobility-Session. Ohne Kraftmuster bleiben beide reine Mobility-Übungen.
--
-- Idempotent, prod-portierbar. Setzt 20261201101000_mobility_type.sql voraus.

begin;
set local lock_timeout = '5s';

update exercises
set strength_pattern = null, covered_patterns = null, updated_at = now()
where mobility_type = 'loaded'
  and (strength_pattern is not null or covered_patterns is not null);

-- Absicherung: keine Loaded-Mobility-Übung mit Kraftmuster
do $$
declare
  v_slugs text;
begin
  select string_agg(slug, ', ') into v_slugs
  from exercises
  where mobility_type = 'loaded' and (strength_pattern is not null or covered_patterns is not null);
  if v_slugs is not null then
    raise exception 'Loaded Mobility mit Kraftmuster: %', v_slugs;
  end if;
end $$;

commit;
