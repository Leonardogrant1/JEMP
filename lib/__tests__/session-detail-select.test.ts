import { SESSION_DETAIL_SELECT } from '@/queries/session-detail-select';

// Regression-Pin für Phase-4-Review Critical 1: die Intervall-/Distanz-Felder
// MÜSSEN selektiert werden, sonst sind Conditioning-Runden und Sprint-Distanzen
// stilles totes Feature (intervalPrescription immer null).
describe('SESSION_DETAIL_SELECT', () => {
    it('selektiert target_rounds und target_distance_meters', () => {
        expect(SESSION_DETAIL_SELECT).toContain('target_rounds');
        expect(SESSION_DETAIL_SELECT).toContain('target_distance_meters');
        // Plyo-Varianten-Label (Sprungkraft vs. Explosivkraft) braucht die Kategorie
        expect(SESSION_DETAIL_SELECT).toContain('category:categories ( slug )');
    });

    it('selektiert workout_plan_session_block_exercise_id für Scope-Mutation', () => {
        // Task 8 braucht die Blueprint-Referenz für die Scope-Mutation
        expect(SESSION_DETAIL_SELECT).toContain('workout_plan_session_block_exercise_id');
    });
});

// Der Session-Logger rechnet die Dauer aus started_at, wenn der lokale Store
// nach einem Neustart/Gerätewechsel keinen Startzeitpunkt mehr hat.
describe('SESSION_DETAIL_SELECT — Session-Logger', () => {
    it('selektiert started_at', () => {
        expect(SESSION_DETAIL_SELECT).toContain('started_at');
    });
    it('selektiert den Modus der Plan-Session (Bestwert-Marke aus in reduzierten Sessions)', () => {
        expect(SESSION_DETAIL_SELECT).toContain('plan_session:workout_plan_sessions ( mode_slug )');
    });
    it('selektiert resolved_load (Hinweis zur Gewichtswahl, wenn der Plan keine Zahl vorgibt)', () => {
        expect(SESSION_DETAIL_SELECT).toContain('resolved_load');
    });
    it('selektiert den Fokus des Plans (Block-Einführung Kraft vs. Muskelaufbau)', () => {
        expect(SESSION_DETAIL_SELECT).toContain('plan:workout_plans ( hypertrophy_focus )');
    });
});

describe('SESSION_DETAIL_SELECT — Mobility', () => {
    it('lädt mobility_type (Loaded Mobility bekommt Satz-Zeilen)', () => {
        expect(SESSION_DETAIL_SELECT).toContain('mobility_type');
    });
});
