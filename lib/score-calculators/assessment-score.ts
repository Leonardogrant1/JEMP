import { jumpLevel, bodyweightStrengthLevel, oneRmLevel, lowerBodyPlyometricsLevel, upperBodyPlyometricsLevel, mobilityEaseLevel, kneeToWallLevel, clapLadderLevel, sprintLevel, codLevel, codTestLevel, cooperLevel } from './index';
import type { JumpExercise, BodyweightExercise, OneRmExercise, LowerBodyPlyometricsExercise, UpperBodyPlyometricsExercise, SprintExercise, CodTest } from './index';
import { calculateAge } from '@/types/user-data';

export type AssessmentUserProfile = {
    gender: 'male' | 'female';
    weight_kg: number;
    height_cm: number;
    birth_date: string;
};

type ScoreEntry =
    | { type: 'jump';       exercise: JumpExercise }
    | { type: 'bodyweight'; exercise: BodyweightExercise }
    | { type: 'one_rm';     exercise: OneRmExercise }
    | { type: 'lower_plyo'; exercise: LowerBodyPlyometricsExercise }
    | { type: 'upper_plyo'; exercise: UpperBodyPlyometricsExercise }
    | { type: 'mobility' }
    | { type: 'knee_to_wall' }
    | { type: 'clap_ladder' }
    | { type: 'sprint';     exercise: SprintExercise }
    | { type: 'cod' }
    | { type: 'cod_test';  test: CodTest }
    | { type: 'cooper' };

const ASSESSMENT_SCORE_MAP: Record<string, ScoreEntry> = {
    // Jumps
    vertical_jump:              { type: 'jump',       exercise: 'vertical_jump' },
    broad_jump:                 { type: 'jump',       exercise: 'broad_jump' },
    box_jump:                   { type: 'jump',       exercise: 'box_jump' },
    // Strength — bodyweight
    max_pushups:                { type: 'bodyweight', exercise: 'pushup' },
    max_pullups:                { type: 'bodyweight', exercise: 'pullup' },
    max_dips:                   { type: 'bodyweight', exercise: 'dips' },
    // Strength — 1RM
    back_squat_1rm:             { type: 'one_rm',     exercise: 'back_squat' },
    hip_thrust_1rm:             { type: 'one_rm',     exercise: 'hip_thrust' },
    romanian_deadlift_1rm:      { type: 'one_rm',     exercise: 'romanian_deadlift' },
    bench_press_1rm:            { type: 'one_rm',     exercise: 'bench_press' },
    weighted_pullups_1rm:       { type: 'one_rm',     exercise: 'weighted_pullups' },
    // Sprints (Säule seit Phase 5 — Attribution über assessments.category_id)
    sprint_10m:                 { type: 'sprint',     exercise: '10m_sprint' },
    sprint_30m:                 { type: 'sprint',     exercise: '30m_sprint' },
    sprint_10m_flying:          { type: 'sprint',     exercise: '10m_sprint_flying' },
    // Change of Direction
    agility_505:                { type: 'cod' },
    pro_agility_shuttle_test:   { type: 'cod_test',   test: 'pro_agility' },
    hexagon_test:               { type: 'cod_test',   test: 'hexagon' },
    // Conditioning (RST läuft über den eigenen Flow, nicht über diese Map)
    cooper_test:                { type: 'cooper' },
    // Upper body plyometrics
    mb_chest_throw:             { type: 'upper_plyo', exercise: 'mb_chest_throw_cm' },
    mb_rotational_throw:        { type: 'upper_plyo', exercise: 'mb_rotational_throw_cm' },
    mb_overhead_throw:          { type: 'upper_plyo', exercise: 'mb_overhead_throw_cm' },
    clap_pushups:               { type: 'upper_plyo', exercise: 'clap_push_ups' },
    clap_pushup_ladder:         { type: 'clap_ladder' },
    // Mobility — 1–10 ease rating
    // Mobility — gemessen (cm)
    knee_to_wall:               { type: 'knee_to_wall' },
    deep_squat_hold:            { type: 'mobility' },
    pigeon_pose:                { type: 'mobility' },
    hip_90_90_switch:           { type: 'mobility' },
    couch_stretch:              { type: 'mobility' },
    thomas_test:                { type: 'mobility' },
    standing_toe_touch:         { type: 'mobility' },
    seated_forward_fold:        { type: 'mobility' },
    thoracic_rotation:          { type: 'mobility' },
    cat_cow_range:              { type: 'mobility' },
    thread_the_needle:          { type: 'mobility' },
    behind_back_clasp:          { type: 'mobility' },
    wall_slide:                 { type: 'mobility' },
    ankle_dorsiflexion:         { type: 'mobility' },
};

/** Alter in vollen Jahren an einem Stichtag (wie calculateAge, nur nicht „heute“). */
export function ageAt(birthday: string, date: Date): number {
    const birth = new Date(birthday);
    let age = date.getFullYear() - birth.getFullYear();
    const m = date.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && date.getDate() < birth.getDate())) age--;
    return age;
}

/**
 * Returns a 1-100 level score for an assessment result.
 * Returns null if no calculator is mapped for this slug.
 */
export function calculateAssessmentScore(
    assessmentSlug: string,
    value: number,
    profile: AssessmentUserProfile,
    /** Stichtag fürs Alter (Neuberechnung alter Ergebnisse); Default heute */
    asOf?: Date,
): number | null {
    const entry = ASSESSMENT_SCORE_MAP[assessmentSlug];
    if (!entry) return null;

    const { gender, weight_kg, height_cm, birth_date } = profile;
    const age = asOf ? ageAt(birth_date, asOf) : calculateAge(birth_date);

    switch (entry.type) {
        case 'jump':
            return jumpLevel(value, height_cm, weight_kg, age, gender, entry.exercise);
        case 'bodyweight':
            return bodyweightStrengthLevel(value, weight_kg, age, gender, entry.exercise);
        case 'one_rm': {
            // Weighted pull-ups: user enters added weight only — add bodyweight internally
            const liftedWeight = entry.exercise === 'weighted_pullups' ? value + weight_kg : value;
            return oneRmLevel(liftedWeight, weight_kg, age, gender, entry.exercise);
        }
        case 'lower_plyo':
            return lowerBodyPlyometricsLevel(value, weight_kg, age, gender, entry.exercise);
        case 'upper_plyo':
            return upperBodyPlyometricsLevel(value, weight_kg, age, gender, entry.exercise);
        case 'mobility':
            return mobilityEaseLevel(value);
        case 'knee_to_wall':
            return kneeToWallLevel(value, gender);
        case 'clap_ladder':
            return clapLadderLevel(value, gender);
        case 'sprint':
            return sprintLevel(value, weight_kg, age, gender, entry.exercise);
        case 'cod':
            return codLevel(value, weight_kg, age, gender);
        case 'cod_test':
            return codTestLevel(value, age, gender, entry.test);
        case 'cooper':
            return cooperLevel(value, age, gender);
    }
}
