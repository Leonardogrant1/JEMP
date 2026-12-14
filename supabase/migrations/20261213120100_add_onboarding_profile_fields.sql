-- Chat-Onboarding V1, Task 1: neue Profilfelder (Saisonphase, Wettkampftermin, Trainingserfahrung, Freitext-Sport)
-- RLS: bestehende Policy "Users can update own profile" gilt zeilenweise, also auch für die neuen Spalten.

begin;
set local lock_timeout = '5s';

alter table user_profiles
  add column if not exists season_phase text,
  add column if not exists competition_date date,
  add column if not exists training_experience text,
  add column if not exists sport_free_text text;

alter table user_profiles drop constraint if exists user_profiles_season_phase_check;
alter table user_profiles add constraint user_profiles_season_phase_check
  check (season_phase is null or season_phase in ('off_season', 'pre_season', 'in_season'));

alter table user_profiles drop constraint if exists user_profiles_training_experience_check;
alter table user_profiles add constraint user_profiles_training_experience_check
  check (training_experience is null or training_experience in ('beginner', 'intermediate', 'experienced'));

commit;
