import type { CategoryI18n } from '@/constants/category-labels';
import type { AthleticGroup } from '@/constants/athletic-groups';
import type { Chapter, NodeMeta } from '@/lib/chat-onboarding/flow-nav';
import type { PlanTopic } from '@/lib/plan-chat/topics';
import type { ConfirmedChoice } from '@/lib/injury-constraints';
import type { OnboardingState } from '@/stores/onboarding-store';
import type { TFunction } from 'i18next';
import type { ComponentType, ReactNode } from 'react';

// ── Geladene Listen (Supabase) — von der Engine einmal geholt ─────────────

export type SportRow = { id: string; slug: string; athletic_group: AthleticGroup | null };
export type CategoryRow = { id: string; slug: string; name_i18n: CategoryI18n };
export type PresetRow = {
    categoryId: string;
    slug: string;
    level: number;
    name_i18n: CategoryI18n;
    description_i18n: CategoryI18n;
};
export type EnvRow = { id: string; slug: string; name_i18n: Record<string, string> | null };

/** Welcher Ablauf auf der Chat-Engine läuft — landet als onboarding_variant im Tracking. */
export type ChatVariant = 'chat' | 'plan_chat';

export type ChatData = {
    sports: SportRow[] | null;
    categories: CategoryRow[] | null;
    environments: EnvRow[] | null;
    /** Relevanz-Presets der aktuellen sport_id; null solange sie lädt. */
    presets: PresetRow[] | null;
    presetsError: boolean;
    baseError: boolean;
    reload: () => void;
};

// ── Engine-lokaler Zustand (kein Store-Feld) ─────────────────────────────

export type ChatLocal = {
    /** Letzte Freitext-Auflösung — Knoten sport_group_pick nur nach 'pick_group'. */
    sportResolution: 'resolved' | 'pick_group' | null;
    /** Freitext ohne Zuordnung, für die Gruppen-Frage. */
    unmatchedText: string | null;
    /** „Selbst anpassen“ beim Schwerpunkt-Knoten gewählt → PillarStepper-Screen. */
    customizePillars: boolean;
    /** Plan-Chat: gewählte Themen; null = noch nicht gefragt (nichts versteckt). */
    planTopics: PlanTopic[] | null;
    /** Plan-Chat: „Einstellungen behalten?“ — null = noch nicht beantwortet. */
    keepSettings: boolean | null;
    /** Verletzungen inline bestätigt → Speichern setzt die Extraktion nicht auf pending. */
    injuriesConfirmed: boolean;
    /** Plan-Chat: im Chat bestätigte Constraints, geschrieben erst beim Abschluss (nach dem Speichern). */
    pendingInjuryConfirm: { choices: ConfirmedChoice[]; note: string | null } | null;
    /** Plan-Chat: Trainingstage kamen ohne Thema „schedule“, weil die Woche ungültig war. */
    scheduleAutoAdded: boolean;
    /** Plan-Chat: Speichern/Generierung fehlgeschlagen → build zeigt „Nochmal versuchen“. */
    buildFailed: boolean;
};

export const INITIAL_CHAT_LOCAL: ChatLocal = {
    sportResolution: null,
    unmatchedText: null,
    customizePillars: false,
    planTopics: null,
    keepSettings: null,
    injuriesConfirmed: false,
    pendingInjuryConfirm: null,
    scheduleAutoAdded: false,
    buildFailed: false,
};

export type ChatRuntime = { local: ChatLocal; data: ChatData };

export type FlowSkip = (s: OnboardingState, rt: ChatRuntime) => boolean;

type NodeBase = {
    id: string;
    chapter: Chapter;
    skip?: FlowSkip;
    /**
     * Antwort im Verlauf antippen zum Ändern (Onboarding):
     * 'resume' = spätere Fragen hängen nicht davon ab → nach der Korrektur dort weiter, wo der User war;
     * undefined = ab hier nochmal fragen (vorausgefüllt); false = nicht änderbar (System-Abfragen).
     */
    edit?: 'resume' | false;
};

/** sensitive: Nutzer-Blase mit PII/Gesundheitsdaten — von Session-Replays ausgenommen. */
export type BubbleOpts = { sensitive?: boolean };

export type AskCtx = {
    variant: ChatVariant;
    state: OnboardingState;
    /** Patch oder Updater — Updater bekommt den aktuellen Store-Stand (wichtig nach await). */
    set: (p: Partial<OnboardingState> | ((s: OnboardingState) => Partial<OnboardingState>)) => void;
    /**
     * Antwort des Besuchs beanspruchen, dann fn (Write + Tracking + answer) ausführen.
     * false = schon beantwortet (Doppel-Tipp) → fn läuft nicht. Jede Antwort mit
     * Write oder Event läuft hierüber, damit nichts doppelt geschrieben/getrackt wird.
     */
    commit: (fn: () => unknown) => boolean;
    /** Nutzer-Blase (null = keine), dann Reaktions-Blasen mit Tipp-Punkten, dann weiter. */
    answer: (userText: string | null, reaction?: string[], opts?: BubbleOpts) => void;
    t: TFunction;
    rt: ChatRuntime;
    setLocal: (p: Partial<ChatLocal>) => void;
    /** Zwischen-Blasen innerhalb eines Knotens (z. B. Ja → „Wann ungefähr?“). */
    say: (texts: string[], opts?: BubbleOpts & { user?: string }) => Promise<boolean>;
    /** Tipp-Punkte, während der Knoten auf etwas wartet (KI-Zuordnung, Extraktion). */
    setBusy: (busy: boolean) => void;
    /** Zu einem früheren Knoten springen (Verlauf wird bis dorthin gekürzt). */
    jumpTo: (nodeId: string) => void;
};

export type AskNode = NodeBase & {
    kind: 'ask';
    coach: (s: OnboardingState, t: TFunction, rt: ChatRuntime) => string[];
    render: (ctx: AskCtx) => ReactNode;
    /**
     * Antwort-Dock: scroll false bei Rädern (NumberWheel scrollt selbst, das Dock
     * darf die Geste nicht abfangen); maxHeight als Anteil der Fensterhöhe (Default 0.5).
     */
    dock?: { scroll?: boolean; maxHeight?: number };
};

export type ScreenNode = NodeBase & {
    kind: 'screen';
    component: ComponentType;
    initialCanContinue?: boolean;
    showContinueButton?: boolean;
    continueButtonText?: (t: TFunction) => string;
    preContinue?: () => Promise<void>;
    /** Header „Schritt n von m“ im Kapitel (Körperdaten). */
    step?: { n: number; total: number };
};

export type ChatNode = AskNode | ScreenNode;

/** Knoten → NodeMeta für flow-nav; skip bekommt den aktuellen Runtime-Zustand. */
export function toMetas(nodes: ChatNode[], rt: ChatRuntime): NodeMeta[] {
    return nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        chapter: n.chapter,
        skip: n.skip ? (s: OnboardingState) => n.skip!(s, rt) : undefined,
    }));
}

/**
 * Für die Sportart sichtbare Kategorien (Relevanz > 0, aktiv) — gleiche Regel
 * wie pillar-stepper-step. Ohne Presets (Ladefehler) werden alle aktiven gefragt.
 */
export function visibleCategorySlugs(data: ChatData): Set<string> {
    const active = new Set((data.categories ?? []).map((c) => c.slug));
    if (data.presets && data.presets.length > 0) {
        return new Set(data.presets.filter((p) => p.level > 0 && active.has(p.slug)).map((p) => p.slug));
    }
    return active;
}
