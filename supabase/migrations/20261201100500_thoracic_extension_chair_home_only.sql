-- thoracic_extension_chair nur noch zuhause (Leonardo, 01.12.).
--
-- Die Übung war für gym, outdoor und home freigegeben — im Gym und draußen
-- gibt es aber keinen Stuhl, und für einen Athletik-Plan ist sie dort ohnehin
-- die schwächere Wahl (thoracic_foam_roll & Co. decken die Brustwirbelsäule
-- ab). Zuhause bleibt sie als Option ohne Gerät.
--
-- Idempotent, prod-portierbar.

begin;
set local lock_timeout = '5s';

delete from exercise_environments xe
using exercises e, environments env
where xe.exercise_id = e.id
  and xe.environment_id = env.id
  and e.slug = 'thoracic_extension_chair'
  and env.slug <> 'home';

-- Die Übungs-Synchronisation (exercises:pull/push) läuft über updated_at.
update exercises set updated_at = now() where slug = 'thoracic_extension_chair';

commit;
