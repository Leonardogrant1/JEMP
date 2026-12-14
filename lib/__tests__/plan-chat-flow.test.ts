import { buildPlanFlow } from '@/components/plan-chat/flow';
import { INITIAL_CHAT_LOCAL, type ChatData, type ChatLocal, type ChatRuntime } from '@/components/chat-onboarding/flow-types';
import { toMetas, type AskCtx } from '@/components/chat-onboarding/flow-types';
import { autoAddedSchedule } from '@/components/plan-chat/nodes';
import { backTargetIndex, nextIndex } from '@/lib/chat-onboarding/flow-nav';
import { createFinishGuard } from '@/lib/plan-chat/finish-guard';
import { PLAN_TOPICS, type PlanTopic } from '@/lib/plan-chat/topics';
import type { TFunction } from 'i18next';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
// Nur Knotenliste + Skips — Rendering-Abhängigkeiten der Onboarding-Knoten stummschalten
jest.mock('@/lib/tracking/tracker-manager', () => ({ trackerManager: { track: jest.fn() } }));
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@/components/onboarding/steps/complete-step', () => ({ CompleteStep: () => null }));
jest.mock('@/components/onboarding/steps/personalization-step', () => ({ PersonalizationStep: () => null }));
jest.mock('@/components/onboarding/steps/plan-ready-step', () => ({ PlanReadyStep: () => null }));
jest.mock('@/components/onboarding/steps/referral-code-step', () => ({ ReferralCodeStep: () => null }));
jest.mock('@/components/onboarding/steps/trial-offer-step', () => ({ TrialOfferStep: () => null }));

const data: ChatData = {
    sports: [], categories: [], environments: [], presets: [],
    presetsError: false, baseError: false, reload: () => {},
};

function rt(local: Partial<ChatLocal>): ChatRuntime {
    return { local: { ...INITIAL_CHAT_LOCAL, ...local }, data };
}

function baseState(patch: Partial<OnboardingState> = {}): OnboardingState {
    useOnboardingStore.getState().reset();
    // Gültige Athletik-Woche: keine Sport-Termine (low) → 2–5 Tage, 3 gewählt
    return { ...useOnboardingStore.getState(), preferred_workout_days: [1, 3, 5], ...patch };
}

function visibleIds(mode: 'returning' | 'incomplete', s: OnboardingState, r: ChatRuntime): string[] {
    return buildPlanFlow(mode).filter((n) => !n.skip?.(s, r)).map((n) => n.id);
}

describe('buildPlanFlow', () => {
    it('returning: keep, topics, dann die Themen-Knoten in fester Reihenfolge, zuletzt build', () => {
        const ids = buildPlanFlow('returning').map((n) => n.id);
        expect(ids.slice(0, 7)).toEqual(['keep', 'topics', 'phase', 'game_days', 'sport_days', 'sport_intensity', 'environment']);
        expect(ids[ids.length - 1]).toBe('build');
        expect(ids).toEqual([
            'keep', 'topics',
            'phase', 'game_days', 'sport_days', 'sport_intensity',
            'environment', 'equipment_gym', 'equipment_home', 'equipment_outdoor',
            'pillars', 'pillars_edit', 'sprint_club', 'sprint_distance',
            'workout_days', 'week_plan',
            'height', 'weight',
            'injuries', 'injuries_confirm',
            'build',
        ]);
    });

    it('alle Knoten im Kapitel 1, nur das Intro ohne Kapitel', () => {
        expect(buildPlanFlow('returning').every((n) => n.chapter === 1)).toBe(true);
        const incomplete = buildPlanFlow('incomplete');
        expect(incomplete[0]).toMatchObject({ id: 'incomplete_intro', chapter: null });
        expect(incomplete.slice(1).every((n) => n.chapter === 1)).toBe(true);
    });

    it('incomplete: von der ersten Frage gibt es kein Zurück aufs Intro', () => {
        const flow = buildPlanFlow('incomplete');
        const s = baseState();
        const r = rt({ planTopics: [...PLAN_TOPICS] });
        const metas = toMetas(flow, r);
        const first = nextIndex(metas, 0, s);
        // Ohne Sportgruppe keine Phasenfrage → erste Frage ist die Sport-Woche
        expect(flow[first].id).toBe('sport_days');
        expect(backTargetIndex(metas, first, s)).toBe(-1);
        // Von der zweiten Frage zurück auf die erste, nicht weiter
        const second = nextIndex(metas, first, s);
        expect(backTargetIndex(metas, second, s)).toBe(first);
    });

    it('returning: von topics zurück auf keep', () => {
        const flow = buildPlanFlow('returning');
        const s = baseState();
        const metas = toMetas(flow, rt({ keepSettings: false }));
        expect(backTargetIndex(metas, 1, s)).toBe(0);
    });

    it('build: nach Fehler Hinweis statt Bau-Nachricht', () => {
        const build = buildPlanFlow('returning').find((n) => n.id === 'build');
        if (!build || build.kind !== 'ask') throw new Error('build fehlt');
        const t = ((k: string) => k) as unknown as TFunction;
        const s = baseState();
        expect(build.coach(s, t, rt({}))).toEqual(['plan_chat.build_message']);
        expect(build.coach(s, t, rt({ buildFailed: true }))).toEqual(['plan_chat.build_failed']);
    });

    it('stabil: gleicher Modus liefert dieselbe Knotenliste (Engine hält flow in Closures)', () => {
        expect(buildPlanFlow('returning')).toBe(buildPlanFlow('returning'));
        expect(buildPlanFlow('incomplete')).toBe(buildPlanFlow('incomplete'));
    });

    it('Einstellungen behalten: alles außer keep und build übersprungen', () => {
        const s = baseState({
            athletic_group: 'sprint_field', sport_slug: 'soccer', season_phase: 'in_season',
            schedule_notes: 'Knie', environmentIds: ['e1'], environmentSlugs: ['gym'],
            pillarLevels: [{ categoryId: 'c1', slug: 'sprints', level: 2 }],
        });
        const r = rt({ keepSettings: true, planTopics: [] });
        expect(visibleIds('returning', s, r)).toEqual(['keep', 'build']);
    });

    it('nur Körperdaten: height und weight (Woche gültig)', () => {
        const s = baseState();
        const r = rt({ keepSettings: false, planTopics: ['body'] });
        expect(visibleIds('returning', s, r)).toEqual(['keep', 'topics', 'height', 'weight', 'build']);
    });

    it('nur Körperdaten, aber Woche ungültig → Trainingstage kommen automatisch', () => {
        const s = baseState({ preferred_workout_days: [1] });
        const r = rt({ keepSettings: false, planTopics: ['body'] });
        expect(visibleIds('returning', s, r)).toEqual(['keep', 'topics', 'workout_days', 'week_plan', 'height', 'weight', 'build']);
    });

    it('bisheriger Onboarding-Skip bleibt: pillars_edit nur nach „Selbst anpassen“', () => {
        const s = baseState();
        const topics: PlanTopic[] = ['focus'];
        expect(visibleIds('returning', s, rt({ keepSettings: false, planTopics: topics }))).not.toContain('pillars_edit');
        expect(visibleIds('returning', s, rt({ keepSettings: false, planTopics: topics, customizePillars: true }))).toContain('pillars_edit');
    });

    it('Fußballer, Saison läuft: „Nein → Sport-Woche + Körperdaten“', () => {
        const s = baseState({
            athletic_group: 'sprint_field', sport_slug: 'soccer', season_phase: 'in_season',
            weekly_schedule: {
                sessions: [
                    { day_of_week: 2, type: 'team_training', intensity: 5 },
                    { day_of_week: 6, type: 'game', intensity: 8 },
                ],
                notes: null,
            },
            preferred_workout_days: [1, 4],
        });
        const r = rt({ keepSettings: false, planTopics: ['sport_week', 'body'] });
        expect(visibleIds('returning', s, r)).toEqual([
            'keep', 'topics', 'phase', 'game_days', 'sport_days', 'sport_intensity', 'height', 'weight', 'build',
        ]);
    });

    it('incomplete: kein keep, topics übersprungen, Intro zuerst, alle Themen', () => {
        const flow = buildPlanFlow('incomplete');
        expect(flow.map((n) => n.id)).not.toContain('keep');
        expect(flow[0].id).toBe('incomplete_intro');
        const s = baseState();
        const ids = visibleIds('incomplete', s, rt({ planTopics: ['sport_week', 'locations', 'focus', 'schedule', 'body', 'injuries'] }));
        expect(ids).not.toContain('topics');
        expect(ids).toEqual(expect.arrayContaining(['incomplete_intro', 'sport_days', 'environment', 'pillars', 'workout_days', 'week_plan', 'height', 'weight', 'injuries', 'build']));
    });
});

describe('auto_added_schedule', () => {
    function workoutCtx(planTopics: PlanTopic[] | null) {
        const node = buildPlanFlow('returning').find((n) => n.id === 'workout_days');
        if (!node || node.kind !== 'ask') throw new Error('workout_days fehlt');
        const ctx = {
            rt: rt({ keepSettings: false, planTopics }),
            setLocal: jest.fn(),
            answer: jest.fn(),
        } as unknown as AskCtx;
        // render liefert das Onboarding-Widget mit dem umhüllten ctx
        const el = node.render(ctx) as { props: { ctx: AskCtx } };
        return { ctx, wrapped: el.props.ctx };
    }

    it('Antwort ohne Thema schedule markiert, Antwort wird durchgereicht', () => {
        const { ctx, wrapped } = workoutCtx(['body']);
        expect(ctx.setLocal).not.toHaveBeenCalled(); // nur Anzeigen zählt nicht
        wrapped.answer('Mo, Do');
        expect(ctx.setLocal).toHaveBeenCalledWith({ scheduleAutoAdded: true });
        expect(ctx.answer).toHaveBeenCalledWith('Mo, Do');
    });

    it('mit Thema schedule keine Markierung', () => {
        const { ctx, wrapped } = workoutCtx(['schedule']);
        wrapped.answer('Mo, Do');
        expect(ctx.setLocal).not.toHaveBeenCalled();
    });

    it('Abschluss-Wert: nur ohne schedule, mit Markierung', () => {
        expect(autoAddedSchedule({ planTopics: ['body'], scheduleAutoAdded: true })).toBe(true);
        expect(autoAddedSchedule({ planTopics: ['body'], scheduleAutoAdded: false })).toBe(false);
        expect(autoAddedSchedule({ planTopics: ['schedule', 'body'], scheduleAutoAdded: true })).toBe(false);
        expect(autoAddedSchedule({ planTopics: null, scheduleAutoAdded: true })).toBe(false);
    });
});

describe('createFinishGuard', () => {
    it('zweiter Aufruf während der erste läuft → false', async () => {
        const guard = createFinishGuard();
        let release!: () => void;
        const first = guard.run(() => new Promise<void>((r) => { release = r; }));
        await expect(guard.run(async () => {})).resolves.toBe(false);
        release();
        await expect(first).resolves.toBe(true);
    });

    it('nach Erfolg bleibt er gesperrt (Screen schließt sich)', async () => {
        const guard = createFinishGuard();
        await guard.run(async () => {});
        const fn = jest.fn();
        await expect(guard.run(fn)).resolves.toBe(false);
        expect(fn).not.toHaveBeenCalled();
    });

    it('nach Fehler wieder frei, Fehler wird weitergereicht', async () => {
        const guard = createFinishGuard();
        await expect(guard.run(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
        await expect(guard.run(async () => {})).resolves.toBe(true);
    });
});
