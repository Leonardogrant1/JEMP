import { Enums } from "@/database.types";

export type Gender = 'male' | 'female' | 'other';

export type ScheduleSessionType = "team_training" | "game" | "tournament";

export type SessionDuration = Enums<'session_duration'>;


export type ScheduleSession = {
  type: ScheduleSessionType;
  intensity: number;
  day_of_week: number;
};

export type WeeklySchedule = {
  notes: string | null;
  sessions: ScheduleSession[];
};

export type UserProfile = {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  birth_date: string | null
  gender: Gender | null
  sport_id: string | null
  sport?: { id: string; slug: string } | null
  height_in_cm: number | null
  weight_in_kg: number | null
  preferred_workout_days: number[]
  preferred_session_duration: SessionDuration | null
  schedule_notes: string | null
  season_phase: 'off_season' | 'pre_season' | 'in_season' | null
  competition_date: string | null
  training_experience: 'beginner' | 'intermediate' | 'experienced' | null
  sport_free_text: string | null
  sprints_covered_by_club: boolean
  sprint_distance: 'under_20m' | '20_40m' | 'over_40m' | null
  preferred_day_durations: Array<{ day_of_week: number; minutes: number }> | null
  unit_system: 'metric' | 'imperial'
  preferred_language: 'en' | 'de' | null
  push_token: string | null
  timezone: string | null
  has_onboarded: boolean
  referral_code: string | null
  created_at: string
  updated_at: string
  last_active_at: string
}