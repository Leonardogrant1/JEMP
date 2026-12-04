import {
    blockCounter, exerciseStatus, isExpandable, isSetLogged, isTickExercise, loggedSetCount,
    nextOpenExerciseId, openSetCount, rowKind, sessionStats,
    isPerSide,
} from '@/lib/session-progress';
import type { PendingSet } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';

function ex(o: Partial<FlatExercise> & { block?: string; laterality?: string; measurement?: string } = {}): FlatExercise {
    const { block = 'lower_strength', laterality = 'bilateral', measurement = 'reps', ...rest } = o;
    return {
        id: 'e1',
        workout_plan_session_block_exercise_id: null,
        blockId: 'b1',
        blockType: { slug: block },
        exercise: {
            id: 'x1', name: 'Übung', body_region: null, movement_pattern: null, youtube_url: null,
            thumbnail_storage_path: null, video_storage_path: null, laterality, measurement_type: measurement,
            category: null, equipment: [],
        },
        target_sets: 3, target_reps_min: 6, target_reps_max: 8, target_duration_seconds: null,
        target_rest_seconds: 120, target_distance_meters: null, target_rounds: null,
        target_load_type: 'kg', target_load_value: 80, is_amrap: false,
        ...rest,
    };
}

function set(o: Partial<PendingSet> = {}): PendingSet {
    return {
        workout_session_id: 's1', workout_session_block_id: 'b1', workout_session_block_exercise_id: 'e1',
        set_number: 1, side: 'bilateral', performed_reps: 5, performed_duration_seconds: null,
        performed_load_value: 80, performed_rpe: null, performed_distance_meters: null,
        ...o,
    };
}

describe('rowKind', () => {
    it('unterscheidet Last, Wdh., Dauer, Distanz, Intervall', () => {
        expect(rowKind(ex())).toBe('load');
        expect(rowKind(ex({ target_load_type: null, target_load_value: null }))).toBe('reps');
        expect(rowKind(ex({ measurement: 'duration', target_duration_seconds: 30 }))).toBe('duration');
        expect(rowKind(ex({ target_distance_meters: 20 }))).toBe('distance');
        expect(rowKind(ex({ measurement: 'reps_or_duration', target_rounds: 6, target_duration_seconds: 30 }))).toBe('duration');
    });
});

describe('Haken-Zeilen', () => {
    it('Warm-up, Cooldown, Mobility sind Haken-Zeilen, Kraft nicht', () => {
        expect(isTickExercise(ex({ block: 'warmup' }))).toBe(true);
        expect(isTickExercise(ex({ block: 'cooldown' }))).toBe(true);
        expect(isTickExercise(ex({ block: 'mobility' }))).toBe(true);
        expect(isTickExercise(ex())).toBe(false);
    });
    it('aufklappbar: alles außer Haken-Zeilen ohne Dauer', () => {
        expect(isExpandable(ex())).toBe(true);
        expect(isExpandable(ex({ block: 'warmup' }))).toBe(false);
        expect(isExpandable(ex({ block: 'warmup', measurement: 'duration', target_duration_seconds: 45 }))).toBe(true);
    });
});

describe('exerciseStatus', () => {
    it('open / partial / done, Zusatzsatz bleibt done', () => {
        const e = ex();
        expect(exerciseStatus(e, [])).toBe('open');
        expect(exerciseStatus(e, [set(), set({ set_number: 2 })])).toBe('partial');
        const three = [1, 2, 3].map(n => set({ set_number: n }));
        expect(exerciseStatus(e, three)).toBe('done');
        expect(exerciseStatus(e, [...three, set({ set_number: 4 })])).toBe('done');
        expect(loggedSetCount(e, [...three, set({ set_number: 4 })])).toBe(3);
    });
});

describe('einseitige Übungen (Review Focus 3)', () => {
    const e = ex({ laterality: 'unilateral' });
    it('nur links geloggt → Satz offen', () => {
        const p = [set({ side: 'left' })];
        expect(isSetLogged(e, 1, p)).toBe(false);
        expect(loggedSetCount(e, p)).toBe(0);
    });
    it('beide Seiten → Satz geloggt', () => {
        const p = [set({ side: 'left' }), set({ side: 'right' })];
        expect(isSetLogged(e, 1, p)).toBe(true);
        expect(loggedSetCount(e, p)).toBe(1);
    });
});

describe('sessionStats / openSetCount', () => {
    const warm = ex({ id: 'w', block: 'warmup', target_sets: 2, target_load_type: null });
    const squat = ex({ id: 'e1' });
    const pct = ex({ id: 'p', target_load_type: 'percent_1rm', target_load_value: 70 });
    it('Haken-Zeilen zählen nicht, Volumen nur kg', () => {
        const pending = [
            set(), set({ set_number: 2 }),
            set({ workout_session_block_exercise_id: 'w', performed_load_value: null }),
            set({ workout_session_block_exercise_id: 'p', performed_load_value: 70 }),
        ];
        expect(sessionStats([warm, squat, pct], pending)).toEqual({ loggedSets: 3, plannedSets: 6, volumeKg: 800 });
        expect(openSetCount([warm, squat, pct], pending)).toBe(3);
    });
    it('verwaiste Sätze ändern nichts (Review Focus 2)', () => {
        const orphan = set({ workout_session_block_exercise_id: 'gone' });
        expect(sessionStats([squat], [orphan])).toEqual({ loggedSets: 0, plannedSets: 3, volumeKg: 0 });
        expect(exerciseStatus(squat, [orphan])).toBe('open');
    });
});

describe('blockCounter', () => {
    it('zählt fertige Übungen', () => {
        const a = ex({ id: 'a', target_sets: 1 });
        const b = ex({ id: 'b', target_sets: 1 });
        expect(blockCounter([a, b], [set({ workout_session_block_exercise_id: 'a' })])).toEqual({ done: 1, total: 2 });
    });
});

describe('nextOpenExerciseId', () => {
    const w = ex({ id: 'w', block: 'warmup' });
    const a = ex({ id: 'a', target_sets: 1 });
    const b = ex({ id: 'b', target_sets: 1 });
    const c = ex({ id: 'c', target_sets: 1 });
    const done = (id: string) => set({ workout_session_block_exercise_id: id });
    it('überspringt fertige und nicht aufklappbare', () => {
        expect(nextOpenExerciseId([w, a, b, c], [])).toBe('a');
        expect(nextOpenExerciseId([w, a, b, c], [done('a')], 'a')).toBe('b');
        expect(nextOpenExerciseId([w, a, b, c], [done('a'), done('b')], 'a')).toBe('c');
    });
    it('läuft um und liefert null, wenn alles fertig ist', () => {
        expect(nextOpenExerciseId([w, a, b, c], [done('c')], 'c')).toBe('a');
        expect(nextOpenExerciseId([w, a, b, c], [done('a'), done('b'), done('c')], 'b')).toBeNull();
    });
});

// ── Final-Review-Funde ───────────────────────────────────────────────────
import { blockingSessionId, isSideLogged, visibleSetCount } from '@/lib/session-progress';
import { missingTickSets } from '@/lib/set-defaults';

describe('visibleSetCount (Review 2: geloggte Zusatzsätze bleiben sichtbar)', () => {
    const e = ex();
    it('geplant + Zusatzsätze', () => {
        expect(visibleSetCount(e, [], 0)).toBe(3);
        expect(visibleSetCount(e, [], 2)).toBe(5);
    });
    it('ein geloggter Satz 4 von 3 bleibt nach dem Wiederöffnen sichtbar', () => {
        expect(visibleSetCount(e, [set({ set_number: 4 })], 0)).toBe(4);
    });
});

describe('isSideLogged', () => {
    it('prüft genau diese Seite dieses Satzes', () => {
        const p = [set({ set_number: 2, side: 'left' })];
        expect(isSideLogged(ex(), 2, 'left', p)).toBe(true);
        expect(isSideLogged(ex(), 2, 'right', p)).toBe(false);
        expect(isSideLogged(ex(), 1, 'left', p)).toBe(false);
    });
});

describe('missingTickSets (Review 3: Haken füllt auf statt zu löschen)', () => {
    const warm = ex({ block: 'warmup', target_sets: 2, measurement: 'duration', target_duration_seconds: 45, target_reps_min: null, target_reps_max: null });
    it('behält den per Timer geloggten Satz und ergänzt nur den fehlenden', () => {
        const timed = set({ set_number: 1, performed_duration_seconds: 38, performed_reps: null, performed_load_value: null });
        const missing = missingTickSets('s1', warm, [timed]);
        expect(missing.map(s => s.set_number)).toEqual([2]);
    });
    it('alles geloggt → nichts zu ergänzen', () => {
        expect(missingTickSets('s1', warm, [set({ set_number: 1 }), set({ set_number: 2 })])).toEqual([]);
    });
});

describe('blockingSessionId (Review 5/10)', () => {
    const plan = [{ id: 'other', status: 'scheduled' }, { id: 'cur', status: 'scheduled' }];
    it('andere offene Session mit ungesicherten Sätzen blockiert', () => {
        expect(blockingSessionId({ storeSessionId: 'other', hasPendingSets: true, currentSessionId: 'cur', planSessions: plan, planLoaded: true })).toBe('other');
    });
    it('eigene Session, leerer Store oder keine Sätze blockieren nicht', () => {
        expect(blockingSessionId({ storeSessionId: 'cur', hasPendingSets: true, currentSessionId: 'cur', planSessions: plan, planLoaded: true })).toBeNull();
        expect(blockingSessionId({ storeSessionId: null, hasPendingSets: false, currentSessionId: 'cur', planSessions: plan, planLoaded: true })).toBeNull();
        expect(blockingSessionId({ storeSessionId: 'other', hasPendingSets: false, currentSessionId: 'cur', planSessions: plan, planLoaded: true })).toBeNull();
    });
    it('Altlasten einer nicht mehr offenen Session blockieren nicht', () => {
        const done = [{ id: 'other', status: 'completed' }];
        expect(blockingSessionId({ storeSessionId: 'other', hasPendingSets: true, currentSessionId: 'cur', planSessions: done, planLoaded: true })).toBeNull();
        expect(blockingSessionId({ storeSessionId: 'gone', hasPendingSets: true, currentSessionId: 'cur', planSessions: plan, planLoaded: true })).toBeNull();
    });
    it('solange der Plan lädt, wird nichts verworfen (Review 10)', () => {
        expect(blockingSessionId({ storeSessionId: 'other', hasPendingSets: true, currentSessionId: 'cur', planSessions: [], planLoaded: false })).toBe('other');
    });
});

describe('nextOpenExerciseId — Haken-Zeilen klappen nie von selbst auf', () => {
    it('überspringt auch aufklappbare Warm-up-Übungen auf Zeit', () => {
        const timedWarm = ex({ id: 'tw', block: 'warmup', measurement: 'duration', target_duration_seconds: 30 });
        const squat = ex({ id: 'sq' });
        expect(nextOpenExerciseId([timedWarm, squat], [])).toBe('sq');
    });
});

import { nextAfterDone } from '@/lib/session-progress';

describe('nextAfterDone — nach einer fertigen Übung nie über Unfertiges springen', () => {
    const tick = ex({ id: 't1', block: 'warmup' });
    const timed1 = ex({ id: 'w1', block: 'warmup', target_sets: 1, measurement: 'duration', target_duration_seconds: 30 });
    const timed2 = ex({ id: 'w2', block: 'warmup', target_sets: 1, measurement: 'duration', target_duration_seconds: 30 });
    const plyo = ex({ id: 'p', block: 'plyo', target_sets: 1 });
    const done = (id: string) => set({ workout_session_block_exercise_id: id, performed_duration_seconds: 30 });

    it('Warm-up auf Zeit fertig → nächste Warm-up-Übung auf Zeit, nicht der Plyo-Block', () => {
        expect(nextAfterDone([timed1, timed2, plyo], [done('w1')], 'w1')).toBe('w2');
    });
    it('folgt eine offene Haken-Zeile, klappt nichts auf', () => {
        expect(nextAfterDone([timed1, tick, plyo], [done('w1')], 'w1')).toBeNull();
    });
    it('fertige Übungen dazwischen werden übersprungen', () => {
        expect(nextAfterDone([timed1, timed2, plyo], [done('w1'), done('w2')], 'w1')).toBe('p');
    });
    it('am Ende der Liste: zurück zur ersten unfertigen; alles fertig → null', () => {
        expect(nextAfterDone([timed1, plyo], [done('p')], 'p')).toBe('w1');
        expect(nextAfterDone([timed1, plyo], [done('p'), done('w1')], 'p')).toBeNull();
    });
});

describe('isPerSide', () => {
    it('einseitig und abwechselnd gelten pro Seite, beidseitig nicht', () => {
        expect(isPerSide(ex({ laterality: 'unilateral' }))).toBe(true);
        expect(isPerSide(ex({ laterality: 'alternating' }))).toBe(true);
        expect(isPerSide(ex({ laterality: 'bilateral' }))).toBe(false);
    });
});

// ── Fußleiste: aktuelle und nächste Übung ────────────────────────────────
import { currentExerciseId, upcomingExerciseId } from '@/lib/session-progress';

describe('currentExerciseId / upcomingExerciseId (Fußleiste)', () => {
    const w = ex({ id: 'w', block: 'warmup', target_sets: 1 });
    const a = ex({ id: 'a', target_sets: 1 });
    const b = ex({ id: 'b', target_sets: 1 });
    const all = [w, a, b];
    const done = (id: string) => set({ workout_session_block_exercise_id: id });

    it('ohne Fokus: die erste unfertige Übung, auch eine Haken-Zeile', () => {
        expect(currentExerciseId(all, [], null)).toBe('w');
        expect(currentExerciseId(all, [done('w')], null)).toBe('a');
    });
    it('der Fokus gilt, solange die Übung unfertig ist', () => {
        expect(currentExerciseId(all, [], 'b')).toBe('b');
    });
    it('fertiger Fokus: die nächste unfertige dahinter, mit Umlauf', () => {
        expect(currentExerciseId(all, [done('a')], 'a')).toBe('b');
        expect(currentExerciseId(all, [done('b')], 'b')).toBe('w');
    });
    it('alles fertig: null', () => {
        expect(currentExerciseId(all, [done('w'), done('a'), done('b')], 'a')).toBeNull();
    });
    it('Weiter: die nächste unfertige hinter der aktuellen, mit Umlauf', () => {
        expect(upcomingExerciseId(all, [], 'w')).toBe('a');
        expect(upcomingExerciseId(all, [done('a')], 'w')).toBe('b');
        expect(upcomingExerciseId(all, [], 'b')).toBe('w');
    });
    it('Weiter: null, wenn nur die aktuelle offen ist', () => {
        expect(upcomingExerciseId(all, [done('w'), done('b')], 'a')).toBeNull();
        expect(upcomingExerciseId(all, [], null)).toBeNull();
    });
});

// ── Beenden-Knopf in der Fußleiste ───────────────────────────────────────
import { allExercisesDone } from '@/lib/session-progress';

describe('allExercisesDone (Beenden-Knopf unten)', () => {
    const warm = ex({ id: 'warm', block: 'warmup', target_sets: 1 });
    const squat = ex({ id: 'squat', target_sets: 2 });
    const lunge = ex({ id: 'lunge', target_sets: 1, laterality: 'unilateral' });
    const cool = ex({ id: 'cool', block: 'cooldown', target_sets: 1 });
    const all = [warm, squat, lunge, cool];
    const s = (id: string, n = 1, side = 'bilateral') => set({ workout_session_block_exercise_id: id, set_number: n, side });
    const everything = [s('warm'), s('squat', 1), s('squat', 2), s('lunge', 1, 'left'), s('lunge', 1, 'right'), s('cool')];

    it('erst wenn jede Übung fertig ist', () => {
        expect(allExercisesDone(all, everything)).toBe(true);
    });
    it('offener Cooldown oder offenes Warm-up: nicht fertig', () => {
        expect(allExercisesDone(all, everything.filter(p => p.workout_session_block_exercise_id !== 'cool'))).toBe(false);
        expect(allExercisesDone(all, everything.filter(p => p.workout_session_block_exercise_id !== 'warm'))).toBe(false);
    });
    it('ein fehlender Satz oder eine fehlende Seite: nicht fertig', () => {
        expect(allExercisesDone(all, everything.filter(p => !(p.workout_session_block_exercise_id === 'squat' && p.set_number === 2)))).toBe(false);
        expect(allExercisesDone(all, everything.filter(p => p.side !== 'right'))).toBe(false);
    });
    it('Zusatzsätze ersetzen keine geplanten; nichts geloggt oder keine Übungen: nicht fertig', () => {
        const extra = [...everything.filter(p => p.workout_session_block_exercise_id !== 'cool'), s('squat', 3)];
        expect(allExercisesDone(all, extra)).toBe(false);
        expect(allExercisesDone(all, [])).toBe(false);
        expect(allExercisesDone([], everything)).toBe(false);
    });
    it('Sätze einer fremden Session zählen nicht', () => {
        expect(allExercisesDone(all, [s('other-1'), s('other-2'), s('other-3')])).toBe(false);
    });
});

describe('Loaded Mobility in der Mobility-Session', () => {
    const { makeExercise } = jest.requireActual('@/lib/test-fixtures/session-logger');
    it('bekommt Satz-Zeilen statt eines Hakens', () => {
        expect(isTickExercise(makeExercise({ block: 'mobility', mobilityType: 'loaded' }))).toBe(false);
    });
    it('dynamische und statische Übungen bleiben Haken-Zeilen', () => {
        expect(isTickExercise(makeExercise({ block: 'mobility', mobilityType: 'dynamic' }))).toBe(true);
        expect(isTickExercise(makeExercise({ block: 'mobility', mobilityType: 'static' }))).toBe(true);
        expect(isTickExercise(makeExercise({ block: 'mobility' }))).toBe(true);
    });
    it('Loaded im Warm-up oder Cooldown (Alt-Pläne) bleibt eine Haken-Zeile', () => {
        expect(isTickExercise(makeExercise({ block: 'warmup', mobilityType: 'loaded' }))).toBe(true);
        expect(isTickExercise(makeExercise({ block: 'cooldown', mobilityType: 'loaded' }))).toBe(true);
    });
    it('mit Gewicht: kg + Wdh.; mit Band: nur Wdh.', () => {
        expect(rowKind(makeExercise({ block: 'mobility', mobilityType: 'loaded', target_load_type: 'rpe', target_load_value: 4 }))).toBe('load');
        expect(rowKind(makeExercise({ block: 'mobility', mobilityType: 'loaded', target_load_type: 'bodyweight', target_load_value: null }))).toBe('reps');
    });
    it('zählt nicht in Kopf-Sätze der Haken-Zeilen, sondern als Satz-Übung', () => {
        const loaded = makeExercise({ block: 'mobility', mobilityType: 'loaded', target_sets: 3 });
        expect(sessionStats([loaded], []).plannedSets).toBe(3);
    });
});
