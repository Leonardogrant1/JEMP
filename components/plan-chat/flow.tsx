// Ablauf des Plan-Chats: behalten? → Themen → nur die Fragen der gewählten
// Themen (Onboarding-Knoten aus CHAT_FLOW, Skip kombiniert) → build.
import { CHAT_FLOW } from '@/components/chat-onboarding/flow';
import type { AskNode, ChatNode, FlowSkip } from '@/components/chat-onboarding/flow-types';
import { planNodeHidden, PLAN_TOPICS, TOPIC_NODES } from '@/lib/plan-chat/topics';
import { AutoAnswer, BuildAnswer, KeepAnswer, TopicsAnswer, withScheduleMark } from './nodes';

export type PlanChatMode = 'returning' | 'incomplete';

/** Onboarding-Knoten per ID übernehmen: coach/render/dock bleiben, Skip = Thema ODER bisheriger Skip. */
function topicNode(id: string): ChatNode {
    const base = CHAT_FLOW.find((n) => n.id === id);
    if (!base || base.kind !== 'ask') throw new Error(`plan-chat: Onboarding-Knoten ${id} fehlt`);
    const baseSkip = base.skip;
    const skip: FlowSkip = (s, rt) => rt.local.keepSettings === true
        || planNodeHidden(id, rt.local.planTopics, s)
        || (baseSkip?.(s, rt) ?? false);
    const node: AskNode = { ...base, chapter: 1, skip };
    if (id === 'workout_days') {
        // Ohne Thema „schedule“ kommt die Frage nur, weil die Woche ungültig wurde
        node.render = (ctx) => base.render(withScheduleMark(ctx));
    }
    return node;
}

function buildFlow(mode: PlanChatMode): ChatNode[] {
    const head: ChatNode[] = mode === 'returning'
        ? [{
            id: 'keep', kind: 'ask', chapter: 1,
            coach: (s, t) => [s.first_name
                ? t('plan_chat.keep_question', { name: s.first_name })
                : t('plan_chat.keep_question_plain')],
            render: (ctx) => <KeepAnswer ctx={ctx} />,
        }]
        : [{
            // Engine startet immer mit flow[0] — deshalb ein eigener Intro-Knoten. Ohne
            // Kapitel: kein Zurück-Ziel, die Blase wird nicht erneut abgespielt
            id: 'incomplete_intro', kind: 'ask', chapter: null,
            coach: (_s, t) => [t('plan_chat.incomplete_intro')],
            render: (ctx) => <AutoAnswer ctx={ctx} />,
        }];
    return [
        ...head,
        {
            id: 'topics', kind: 'ask', chapter: 1,
            skip: (_s, rt) => mode === 'incomplete' || rt.local.keepSettings === true,
            coach: (_s, t) => [t('plan_chat.topics_question')],
            render: (ctx) => <TopicsAnswer ctx={ctx} />,
        },
        ...PLAN_TOPICS.flatMap((topic) => TOPIC_NODES[topic].map(topicNode)),
        {
            id: 'build', kind: 'ask', chapter: 1,
            // Nach Fehler springt der Screen hierher zurück: Hinweis + „Nochmal versuchen“
            coach: (_s, t, rt) => [t(rt.local.buildFailed ? 'plan_chat.build_failed' : 'plan_chat.build_message')],
            render: (ctx) => <BuildAnswer ctx={ctx} />,
        },
    ];
}

// Stabil je Modus: die Engine hält flow in Closures und memoisiert toMetas darauf
const FLOWS: Record<PlanChatMode, ChatNode[]> = {
    returning: buildFlow('returning'),
    incomplete: buildFlow('incomplete'),
};

export function buildPlanFlow(mode: PlanChatMode): ChatNode[] {
    return FLOWS[mode];
}
