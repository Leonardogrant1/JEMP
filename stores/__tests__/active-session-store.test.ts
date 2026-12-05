jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import { makeSet as set } from '@/lib/test-fixtures/session-logger';
import { migrateActiveSession, useActiveSessionStore } from '@/stores/active-session-store';

const store = () => useActiveSessionStore.getState();

beforeEach(() => store().clear());

describe('bindSession', () => {
    it('bindet und merkt den Startzeitpunkt', () => {
        store().bindSession('a', '2026-12-01T10:00:00.000Z');
        expect(store()).toMatchObject({ sessionId: 'a', startedAt: '2026-12-01T10:00:00.000Z' });
    });
    it('gleiche Session: Startzeit und Sätze bleiben', () => {
        store().bindSession('a', 't1');
        store().logSets([set()]);
        store().bindSession('a', 't2');
        expect(store().startedAt).toBe('t1');
        expect(store().pendingSets).toHaveLength(1);
    });
    it('gleiche Session ohne Startzeit (alter Screen hat gestartet): wird nachgetragen', () => {
        store().initSession('a', 0, 1);
        store().bindSession('a', 't2');
        expect(store().startedAt).toBe('t2');
    });
    it('andere Session verwirft die alten Sätze', () => {
        store().bindSession('a', 't1');
        store().logSets([set()]);
        store().bindSession('b', 't2');
        expect(store()).toMatchObject({ sessionId: 'b', startedAt: 't2', pendingSets: [], exerciseIdx: 0, currentSet: 1 });
    });
});

describe('removeSets', () => {
    const seed = () => store().logSets([
        set({ set_number: 1 }),
        set({ set_number: 2, side: 'left' }),
        set({ set_number: 2, side: 'right' }),
        set({ workout_session_block_exercise_id: 'e2' }),
    ]);
    it('eine Seite eines Satzes', () => {
        seed();
        store().removeSets('e1', 2, 'left');
        expect(store().pendingSets.map(s => `${s.workout_session_block_exercise_id}${s.set_number}${s.side}`))
            .toEqual(['e11bilateral', 'e12right', 'e21bilateral']);
    });
    it('ganzer Satz', () => {
        seed();
        store().removeSets('e1', 2);
        expect(store().pendingSets).toHaveLength(2);
    });
    it('ganze Übung', () => {
        seed();
        store().removeSets('e1');
        expect(store().pendingSets.map(s => s.workout_session_block_exercise_id)).toEqual(['e2']);
    });
});

describe('migrateActiveSession (Review Focus 1)', () => {
    it('alter Stand ohne startedAt behält Sätze und Fortschritt', () => {
        const s = set();
        expect(migrateActiveSession({ sessionId: 'a', exerciseIdx: 3, currentSet: 2, pendingSets: [s] }, 0))
            .toEqual({ sessionId: 'a', exerciseIdx: 3, currentSet: 2, pendingSets: [s], startedAt: null, pausedMs: 0, pausedAt: null });
    });
    it('leerer Stand → Initialzustand', () => {
        expect(migrateActiveSession(undefined, 0))
            .toEqual({ sessionId: null, exerciseIdx: 0, currentSet: 1, pendingSets: [], startedAt: null, pausedMs: 0, pausedAt: null });
    });
});

describe('alter Screen bleibt unverändert', () => {
    it('initSession + setProgress wie bisher', () => {
        store().initSession('a', 2, 3);
        expect(store()).toMatchObject({ sessionId: 'a', exerciseIdx: 2, currentSet: 3, pendingSets: [] });
        store().logSets([set()]);
        store().initSession('a', 4, 1);
        expect(store()).toMatchObject({ exerciseIdx: 4, currentSet: 1 });
        expect(store().pendingSets).toHaveLength(1);
        store().setProgress(5, 2);
        expect(store()).toMatchObject({ exerciseIdx: 5, currentSet: 2 });
    });
});

describe('Session-Uhr pausieren', () => {
    it('pause merkt den Zeitpunkt, resume rechnet die Pause auf', () => {
        store().bindSession('a', '2026-12-01T10:00:00.000Z');
        store().pauseClock('2026-12-01T10:05:00.000Z');
        expect(store()).toMatchObject({ pausedAt: '2026-12-01T10:05:00.000Z', pausedMs: 0 });
        store().resumeClock('2026-12-01T10:07:00.000Z');
        expect(store()).toMatchObject({ pausedAt: null, pausedMs: 120_000 });
    });
    it('doppeltes Pausieren verschiebt den Zeitpunkt nicht, resume ohne Pause ändert nichts', () => {
        store().bindSession('a', 't1');
        store().pauseClock('2026-12-01T10:05:00.000Z');
        store().pauseClock('2026-12-01T10:06:00.000Z');
        expect(store().pausedAt).toBe('2026-12-01T10:05:00.000Z');
        store().resumeClock('2026-12-01T10:07:00.000Z');
        store().resumeClock('2026-12-01T10:09:00.000Z');
        expect(store().pausedMs).toBe(120_000);
    });
    it('andere Session: Pausen-Stand beginnt bei null', () => {
        store().bindSession('a', 't1');
        store().pauseClock('2026-12-01T10:05:00.000Z');
        store().bindSession('b', 't2');
        expect(store()).toMatchObject({ pausedAt: null, pausedMs: 0 });
    });
});
