// Antwort-Widgets des Plan-Chats: Einstellungen behalten, Themenwahl, Abschluss.
// Die Themen-Fragen selbst nutzen die Onboarding-Widgets unverändert.
import type { AskCtx, ChatLocal } from '@/components/chat-onboarding/flow-types';
import { trackChat } from '@/components/chat-onboarding/nodes/shared';
import { ChoiceCards } from '@/components/chat-onboarding/widgets/choice-cards';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { MultiChips } from '@/components/chat-onboarding/widgets/multi-chips';
import { PLAN_TOPICS, type PlanTopic } from '@/lib/plan-chat/topics';
import { useEffect, useState } from 'react';

type Props = { ctx: AskCtx };

// ── keep ─────────────────────────────────────────────────────────────────

export function KeepAnswer({ ctx }: Props) {
    const { t } = ctx;
    return (
        <ChoiceCards
            options={[
                { id: 'yes', title: t('plan_chat.keep_yes') },
                { id: 'no', title: t('plan_chat.keep_no') },
            ]}
            onSelect={(id) => {
                const keep = id === 'yes';
                ctx.commit(() => {
                    // Ja: keine Themen → alle Fragen übersprungen, direkt build
                    ctx.setLocal(keep
                        ? { keepSettings: true, planTopics: [], scheduleAutoAdded: false }
                        : { keepSettings: false });
                    trackChat(ctx.variant, 'plan_chat_keep_settings', { keep });
                    ctx.answer(t(keep ? 'plan_chat.keep_yes' : 'plan_chat.keep_no'));
                });
            }}
        />
    );
}

// ── topics ───────────────────────────────────────────────────────────────

export function TopicsAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [selected, setSelected] = useState<string[]>(() => ctx.rt.local.planTopics ?? []);

    function confirm() {
        const topics = PLAN_TOPICS.filter((p) => selected.includes(p));
        if (topics.length === 0) return;
        ctx.commit(() => {
            // Neue Themenwahl (auch nach Zurück) → Auto-Markierung neu bestimmen
            ctx.setLocal({ planTopics: topics, scheduleAutoAdded: false });
            trackChat(ctx.variant, 'plan_chat_topics_selected', { topics, count: topics.length });
            ctx.answer(topics.map((p) => t(`plan_chat.topic_${p}`)).join(', '));
        });
    }

    return (
        <MultiChips
            options={PLAN_TOPICS.map((p) => ({ id: p, label: t(`plan_chat.topic_${p}`) }))}
            value={selected}
            onChange={setSelected}
            confirmLabel={t('chat_onboarding.continue')}
            onConfirm={confirm}
            minSelected={1}
        />
    );
}

// ── Knoten ohne Eingabe (Intro, build): beantworten sich selbst einmal ──

export function AutoAnswer({ ctx }: Props) {
    useEffect(() => {
        ctx.commit(() => ctx.answer(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- einmal pro Besuch (Dock-Key)
    }, []);
    return null;
}

/**
 * Startet den Abschluss selbst; direkt nach einem Fehler (Screen springt mit buildFailed
 * hierher) wartet er auf „Nochmal versuchen“. Der Fehler-Zustand wird beim Einblenden
 * verbraucht: Zurück + wieder vor → build startet wieder automatisch.
 */
export function BuildAnswer({ ctx }: Props) {
    const [failed] = useState(() => ctx.rt.local.buildFailed);
    useEffect(() => {
        if (failed) ctx.setLocal({ buildFailed: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- einmal pro Besuch
    }, []);
    if (!failed) return <AutoAnswer ctx={ctx} />;
    return (
        <GradientButton
            label={ctx.t('plan_chat.retry')}
            onPress={() => ctx.commit(() => ctx.answer(null))}
        />
    );
}

// ── Trainingstage ohne Thema „schedule“ (Woche ungültig) → fürs Tracking merken ──

/**
 * ctx für workout_days: erst die tatsächlich gegebene Antwort markiert die Frage als
 * automatisch ergänzt (nur Anzeigen + Zurück zählt nicht). Neue Themenwahl / Keep setzt zurück.
 */
export function withScheduleMark(ctx: AskCtx): AskCtx {
    return {
        ...ctx,
        answer: (...args) => {
            const topics = ctx.rt.local.planTopics;
            if (topics && !topics.includes('schedule')) ctx.setLocal({ scheduleAutoAdded: true });
            ctx.answer(...args);
        },
    };
}

/** auto_added_schedule beim Abschluss: Thema nicht gewählt UND workout_days in diesem Lauf beantwortet. */
export function autoAddedSchedule(local: Pick<ChatLocal, 'planTopics' | 'scheduleAutoAdded'>): boolean {
    const topics: readonly PlanTopic[] = local.planTopics ?? [];
    return local.planTopics !== null && !topics.includes('schedule') && local.scheduleAutoAdded;
}
