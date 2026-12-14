import {
    nextIndex,
    prevAskIndex,
    backTargetIndex,
    chapterProgress,
    resetDownstreamOfSport,
    isValidFirstName,
    visibleIdsBetween,
    type NodeMeta,
} from '@/lib/chat-onboarding/flow-nav';
import type { OnboardingState } from '@/stores/onboarding-store';

const state = {} as OnboardingState;

const nodes: NodeMeta[] = [
    { id: 'intro', kind: 'screen', chapter: null },
    { id: 'a', kind: 'ask', chapter: 1 },
    { id: 'b', kind: 'ask', chapter: 1, skip: () => true },
    { id: 'c', kind: 'ask', chapter: 1 },
    { id: 'd', kind: 'ask', chapter: 2 },
];

describe('nextIndex', () => {
    it('skips nodes whose skip() is true', () => {
        expect(nextIndex(nodes, 1, state)).toBe(3);
    });
    it('returns nodes.length after the last node', () => {
        expect(nextIndex(nodes, 4, state)).toBe(nodes.length);
    });
    it('skips trailing skipped nodes to the end', () => {
        const n: NodeMeta[] = [
            { id: 'x', kind: 'ask', chapter: 1 },
            { id: 'y', kind: 'ask', chapter: 1, skip: () => true },
        ];
        expect(nextIndex(n, 0, state)).toBe(2);
    });
});

describe('prevAskIndex', () => {
    it('skips skipped nodes', () => {
        expect(prevAskIndex(nodes, 3, state)).toBe(1);
    });
    it('returns -1 if none', () => {
        expect(prevAskIndex(nodes, 0, state)).toBe(-1);
    });
});

describe('backTargetIndex', () => {
    it('never targets a node without chapter', () => {
        expect(backTargetIndex(nodes, 1, state)).toBe(-1);
    });
    it('returns the previous visible node otherwise', () => {
        expect(backTargetIndex(nodes, 4, state)).toBe(3);
    });
});

describe('chapterProgress', () => {
    it('returns chapter null for screens without chapter', () => {
        expect(chapterProgress(nodes, 0).chapter).toBeNull();
    });
    it('returns fraction within chapter', () => {
        expect(chapterProgress(nodes, 1)).toEqual({ chapter: 1, fraction: 0 });
        expect(chapterProgress(nodes, 3)).toEqual({ chapter: 1, fraction: 1 });
        expect(chapterProgress(nodes, 4)).toEqual({ chapter: 2, fraction: 0 });
    });
});

describe('resetDownstreamOfSport', () => {
    it('resets exactly the downstream fields', () => {
        expect(resetDownstreamOfSport()).toEqual({
            pillarLevels: [],
            categoryLevels: [],
            sprintClubAnswered: false,
            sprints_covered_by_club: false,
            sprint_distance: null,
            season_phase: null,
            competition_date: null,
        });
    });
});

describe('isValidFirstName', () => {
    it('rejects blank and single-char names', () => {
        expect(isValidFirstName(' ')).toBe(false);
        expect(isValidFirstName('L')).toBe(false);
    });
    it('accepts trimmed names of length >= 2', () => {
        expect(isValidFirstName(' Leo ')).toBe(true);
    });
});

describe('visibleIdsBetween', () => {
    it('lists visible nodes after from up to and including to', () => {
        expect(visibleIdsBetween(nodes, 1, 4, state)).toEqual(['c', 'd']);
    });
    it('is empty when to is the next node or before from', () => {
        expect(visibleIdsBetween(nodes, 3, 3, state)).toEqual([]);
    });
    it('changes when a node becomes visible (edit must not resume then)', () => {
        const opened = nodes.map((n) => (n.id === 'b' ? { ...n, skip: () => false } : n));
        expect(visibleIdsBetween(opened, 1, 4, state)).not.toEqual(visibleIdsBetween(nodes, 1, 4, state));
    });
});
