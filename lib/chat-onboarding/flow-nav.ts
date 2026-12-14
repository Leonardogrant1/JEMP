import type { OnboardingState } from '@/stores/onboarding-store';

export type Chapter = 1 | 2 | 3 | 4 | null;

export type NodeMeta = {
    id: string;
    kind: 'ask' | 'screen';
    chapter: Chapter;
    skip?: (s: OnboardingState) => boolean;
};

const isSkipped = (n: NodeMeta, s: OnboardingState) => !!n.skip?.(s);

/** Nächster nicht übersprungener Knoten nach `from`; `nodes.length` am Ende. */
export function nextIndex(nodes: NodeMeta[], from: number, s: OnboardingState): number {
    for (let i = from + 1; i < nodes.length; i++) {
        if (!isSkipped(nodes[i], s)) return i;
    }
    return nodes.length;
}

/** Vorheriger nicht übersprungener Knoten vor `from`; -1 wenn keiner. */
export function prevAskIndex(nodes: NodeMeta[], from: number, s: OnboardingState): number {
    for (let i = Math.min(from, nodes.length) - 1; i >= 0; i--) {
        if (!isSkipped(nodes[i], s)) return i;
    }
    return -1;
}

/** Zurück-Ziel: vorheriger sichtbarer Knoten, aber nie einer ohne Kapitel (ATT, Abschluss, Plan-Intro); -1 wenn keins. */
export function backTargetIndex(nodes: NodeMeta[], from: number, s: OnboardingState): number {
    const target = prevAskIndex(nodes, from, s);
    return target >= 0 && nodes[target].chapter !== null ? target : -1;
}

/** IDs der sichtbaren Knoten zwischen from (exklusiv) und to (inklusiv) — Vergleich vor/nach einer Korrektur. */
export function visibleIdsBetween(nodes: NodeMeta[], from: number, to: number, s: OnboardingState): string[] {
    const ids: string[] = [];
    for (let i = from + 1; i <= Math.min(to, nodes.length - 1); i++) {
        if (!isSkipped(nodes[i], s)) ids.push(nodes[i].id);
    }
    return ids;
}

/** Position innerhalb des Kapitels des Knotens, 0..1. */
export function chapterProgress(nodes: NodeMeta[], index: number): { chapter: Chapter; fraction: number } {
    const chapter = nodes[index]?.chapter ?? null;
    if (chapter === null) return { chapter: null, fraction: 0 };
    const idxs = nodes.map((n, i) => (n.chapter === chapter ? i : -1)).filter(i => i >= 0);
    if (idxs.length <= 1) return { chapter, fraction: 0 };
    const pos = idxs.indexOf(index);
    return { chapter, fraction: pos / (idxs.length - 1) };
}

/** Alles, was von der Sportwahl abhängt — bei Sportwechsel zurücksetzen. */
export function resetDownstreamOfSport(): Partial<OnboardingState> {
    return {
        pillarLevels: [],
        categoryLevels: [],
        sprintClubAnswered: false,
        sprints_covered_by_club: false,
        sprint_distance: null,
        season_phase: null,
        competition_date: null,
    };
}

export function isValidFirstName(v: string): boolean {
    return v.trim().length >= 2;
}
