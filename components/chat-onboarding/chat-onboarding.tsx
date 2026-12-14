// Chat-Engine (Spec §5.2): spielt einen übergebenen Ablauf (Onboarding-CHAT_FLOW, Plan-Chat) ab, hält den Verlauf und stellt
// screen-Knoten denselben OnboardingControlContext bereit wie der klassische Wrapper.
import { ChapterProgress } from '@/components/chat-onboarding/chapter-progress';
import { ChatBubble } from '@/components/chat-onboarding/chat-bubble';
import { TypingDots } from '@/components/chat-onboarding/typing-dots';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { OnboardingControlContext } from '@/components/onboarding/onboarding-control-context';
import { NoCapture } from '@/components/ui/no-capture';
import { Colors } from '@/constants/theme';
import { useFinishOnboarding } from '@/hooks/use-finish-onboarding';
import { backTargetIndex, nextIndex, visibleIdsBetween, type NodeMeta } from '@/lib/chat-onboarding/flow-nav';
import { bindToVisit, commitOnce, createAnswerClaim } from '@/lib/chat-onboarding/visit-guard';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';
import * as Haptics from 'expo-haptics';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CHAT_FLOW } from './flow';
import {
    INITIAL_CHAT_LOCAL, toMetas, type AskCtx, type BubbleOpts, type ChatLocal, type ChatNode, type ChatRuntime, type ChatVariant,
} from './flow-types';
import { useChatData } from './use-chat-data';

type Entry = {
    key: number;
    /** Knoten, zu dem die Blase gehört — Zurück kürzt ab hier. */
    node: number;
    from: 'coach' | 'user';
    text: string;
    sensitive?: boolean;
};

/** Laufende Korrektur über „Antwort antippen“: wohin danach und was dazwischen im Verlauf stand. */
type EditSession = {
    node: number;
    resumeTo: number;
    /** Sichtbare Knoten zwischen Korrektur und Rücksprung — ändern sie sich, wird nochmal gefragt. */
    between: string[];
    sportId: string | null;
    /** Verlauf der Knoten zwischen Korrektur und Rücksprung, wird beim Fortsetzen wieder eingesetzt. */
    saved: Entry[];
};

// Tipp-Dauer abhängig von der Textlänge (Spec: ca. 500–900 ms)
function typingDelay(text: string): number {
    return Math.min(900, 500 + text.length * 4);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const CHAPTER_KEYS = {
    1: 'chat_onboarding.chapter_1',
    2: 'chat_onboarding.chapter_2',
    3: 'chat_onboarding.chapter_3',
    4: 'chat_onboarding.chapter_4',
} as const;

/** Fortschritt im Kapitel über die NICHT übersprungenen Knoten. */
function chapterFraction(metas: NodeMeta[], index: number, s: OnboardingState): number {
    const chapter = metas[index]?.chapter;
    if (!chapter) return 0;
    const idxs = metas
        .map((m, i) => (m.chapter === chapter && (i === index || !m.skip?.(s)) ? i : -1))
        .filter((i) => i >= 0);
    if (idxs.length <= 1) return 0;
    return idxs.indexOf(index) / (idxs.length - 1);
}

/** Default-Kopf-Titel: Kapitel-Titel des Onboardings (plus „Schritt n von m“). */
function headerTitle(node: ChatNode, t: TFunction): string {
    const chapter = node.chapter;
    if (!chapter) return '';
    const title = t(CHAPTER_KEYS[chapter]);
    if (node.kind === 'screen' && node.step) {
        return t('chat_onboarding.chapter_step', { chapter: title, n: node.step.n, total: node.step.total });
    }
    return title;
}

export type ChatEngineProps = {
    flow: ChatNode[];
    variant: ChatVariant;
    /**
     * Ende des Ablaufs; bekommt den engine-lokalen Zustand (Plan-Chat: Themen, Bestätigung)
     * und Steuerung für einen Wiederholen-Zustand nach Fehler.
     */
    onFinish: (local: ChatLocal, controls: FinishControls) => Promise<void> | void;
    /** Kopf-Titel je Knoten; Default = bisherige Kapitel-Titel des Onboardings. */
    title?: (node: ChatNode, t: TFunction) => string;
    /** Zeigt ein Schließen-X oben rechts im Kapitel-Kopf. */
    onClose?: () => void;
    initialLocal?: Partial<ChatLocal>;
    /** Segmente im Fortschrittsbalken (Default 4 = Onboarding-Kapitel). */
    progressSegments?: number;
};

/** Steuerung für onFinish (Plan-Chat: nach Fehler zurück auf den build-Knoten). */
export type FinishControls = {
    setLocal: (p: Partial<ChatLocal>) => void;
    jumpTo: (nodeId: string) => void;
};

/** Onboarding: die Engine mit CHAT_FLOW; Abschluss über useFinishOnboarding. */
export function ChatOnboarding() {
    const { finishOnboarding } = useFinishOnboarding('chat');
    return <ChatEngine flow={CHAT_FLOW} variant="chat" onFinish={finishOnboarding} />;
}

export function ChatEngine({
    flow, variant, onFinish, title = headerTitle, onClose, initialLocal, progressSegments,
}: ChatEngineProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    const store = useOnboardingStore();
    const setStore = store.set;
    const data = useChatData(store.sport_id);

    const [local, setLocalState] = useState<ChatLocal>(() => ({ ...INITIAL_CHAT_LOCAL, ...initialLocal }));
    const [index, setIndex] = useState(0);
    // = tokenRef beim Betreten eines Knotens: Widget/Screen startet frisch, und
    // Callbacks eines verlassenen Knotens (z. B. nach await) laufen ins Leere
    const [visit, setVisit] = useState(0);
    const [transcript, setTranscript] = useState<Entry[]>([]);
    const [dockOpen, setDockOpen] = useState(false);
    const [dockLocked, setDockLocked] = useState(false);
    const [typing, setTyping] = useState(false);
    const [busy, setBusyState] = useState(false);

    // Screen-Knoten (OnboardingControlContext)
    const [canContinue, setCanContinue] = useState(flow[0].kind === 'screen' ? flow[0].initialCanContinue ?? true : true);
    const [screenLoading, setScreenLoading] = useState(false);
    const [visionDescription, setVisionDescription] = useState('');
    const [isFinishing, setIsFinishing] = useState(false);
    const isFinishingRef = useRef(false);

    // Refs für asynchrone Abläufe (Tipp-Sequenzen, preContinue, Timer der Steps)
    const indexRef = useRef(0);
    const tokenRef = useRef(0);
    const answeredTokenRef = useRef(-1);
    // Antwort-Anspruch pro Besuch (ctx.commit) — greift vor Write und Tracking
    const [answerClaim] = useState(createAnswerClaim);
    const entryKeyRef = useRef(0);
    const localRef = useRef<ChatLocal>({ ...INITIAL_CHAT_LOCAL, ...initialLocal });
    const dataRef = useRef(data);
    const preContinueRef = useRef(false);
    const onDisabledPressRef = useRef<(() => void) | null>(null);
    const scrollRef = useRef<ScrollView>(null);
    const transcriptRef = useRef<Entry[]>([]);
    const editRef = useRef<EditSession | null>(null);

    useEffect(() => { dataRef.current = data; }, [data]);
    useEffect(() => { transcriptRef.current = transcript; }, [transcript]);

    const node = flow[Math.min(index, flow.length - 1)];
    const rt: ChatRuntime = useMemo(() => ({ local, data }), [local, data]);
    const metas = useMemo(() => toMetas(flow, rt), [flow, rt]);

    // Start: erster Knoten (Tracking-Erklärung) tippt wie jeder ask-Knoten
    useEffect(() => {
        if (flow[0].kind === 'ask') enterNode(0, true);
        else trackNodeViewed(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function currentRuntime(): ChatRuntime {
        return { local: localRef.current, data: dataRef.current };
    }

    function trackNodeViewed(i: number) {
        const n = flow[i];
        trackerManager.track('chat_onboarding_node_viewed', { node: n.id, chapter: n.chapter, onboarding_variant: variant });
    }

    function append(entries: Omit<Entry, 'key'>[]) {
        const withKeys = entries.map((e) => ({ ...e, key: ++entryKeyRef.current }));
        setTranscript((tr) => [...tr, ...withKeys]);
    }

    /** Coach-Blasen nacheinander mit Tipp-Punkten; false, wenn inzwischen navigiert wurde. */
    async function typeBubbles(token: number, nodeIdx: number, texts: string[], animate: boolean): Promise<boolean> {
        for (const text of texts) {
            if (animate) {
                setTyping(true);
                await sleep(typingDelay(text));
                if (tokenRef.current !== token) return false;
                setTyping(false);
            }
            append([{ node: nodeIdx, from: 'coach', text }]);
        }
        return tokenRef.current === token;
    }

    function enterNode(i: number, animate: boolean) {
        const token = ++tokenRef.current;
        indexRef.current = i;
        setIndex(i);
        setVisit(token);
        setDockOpen(false);
        setDockLocked(false);
        setTyping(false);
        setBusyState(false);
        const n = flow[i];
        trackNodeViewed(i);
        if (n.kind === 'screen') {
            onDisabledPressRef.current = null;
            setCanContinue(n.initialCanContinue ?? true);
            return;
        }
        const texts = n.coach(useOnboardingStore.getState(), t, currentRuntime());
        typeBubbles(token, i, texts, animate).then((ok) => { if (ok) setDockOpen(true); });
    }

    function advanceFrom(i: number) {
        if (resumeAfterEdit(i)) return;
        const next = nextIndex(toMetas(flow, currentRuntime()), i, useOnboardingStore.getState());
        if (next >= flow.length) {
            finishOnboarding();
            return;
        }
        enterNode(next, true);
    }

    /** Zu einem früheren Knoten: Verlauf bis dorthin kürzen, gespeicherte Antwort bleibt. */
    function goTo(target: number, animate: boolean) {
        setTranscript((tr) => tr.filter((e) => e.node < target));
        enterNode(target, animate);
    }

    function backTargetOf(i: number, rtNow: ChatRuntime, s: OnboardingState): number {
        // Nicht zurück in Knoten ohne Kapitel (ATT-Abfrage, Abschluss-Strecke, Plan-Intro)
        return backTargetIndex(toMetas(flow, rtNow), i, s);
    }

    // ── Antwort antippen zum Ändern (nur Onboarding) ─────────────────────

    function canEdit(nodeIdx: number): boolean {
        const n = flow[nodeIdx];
        return variant === 'chat' && n?.kind === 'ask' && n.chapter !== null && n.edit !== false
            && nodeIdx < indexRef.current && !editRef.current
            && !preContinueRef.current && !isFinishingRef.current;
    }

    function editAt(nodeIdx: number) {
        if (!canEdit(nodeIdx)) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const resumeTo = indexRef.current;
        const s = useOnboardingStore.getState();
        const session: EditSession = {
            node: nodeIdx,
            resumeTo,
            between: visibleIdsBetween(toMetas(flow, currentRuntime()), nodeIdx, resumeTo, s),
            sportId: s.sport_id,
            saved: transcriptRef.current.filter((e) => e.node > nodeIdx && e.node < resumeTo),
        };
        trackerManager.track('chat_onboarding_answer_edit', { node: flow[nodeIdx].id, from_node: flow[resumeTo].id, onboarding_variant: variant });
        goTo(nodeIdx, false);
        editRef.current = session;
    }

    /** Nach der Korrektur zurück zur Frage, an der der User war — nur wenn nichts dazwischen davon abhängt. */
    function resumeAfterEdit(i: number): boolean {
        const session = editRef.current;
        if (!session || session.node !== i) return false;
        editRef.current = null;
        const s = useOnboardingStore.getState();
        const unchanged = flow[i].edit === 'resume'
            && s.sport_id === session.sportId
            && visibleIdsBetween(toMetas(flow, currentRuntime()), i, session.resumeTo, s).join('|') === session.between.join('|');
        if (!unchanged) return false;
        setTranscript((tr) => [...tr, ...session.saved]);
        enterNode(session.resumeTo, true);
        return true;
    }

    function back() {
        if (preContinueRef.current || isFinishingRef.current) return;
        editRef.current = null;
        const target = backTargetOf(indexRef.current, currentRuntime(), useOnboardingStore.getState());
        if (target >= 0) goTo(target, false);
    }

    // ── ask-Kontext ──────────────────────────────────────────────────────

    function setLocal(p: Partial<ChatLocal>) {
        localRef.current = { ...localRef.current, ...p };
        setLocalState(localRef.current);
    }

    function answer(userText: string | null, reaction: string[] = [], opts: BubbleOpts = {}) {
        const i = indexRef.current;
        const token = tokenRef.current;
        // Doppel-Tipp oder veralteter Callback → ignorieren
        if (answeredTokenRef.current === token) return;
        answeredTokenRef.current = token;
        trackerManager.track('chat_onboarding_answer', { node: flow[i].id, onboarding_variant: variant });
        setDockOpen(false);
        setBusyState(false);
        if (userText) append([{ node: i, from: 'user', text: userText, sensitive: opts.sensitive }]);
        typeBubbles(token, i, reaction, true).then((ok) => { if (ok) advanceFrom(i); });
    }

    function commit(fn: () => unknown): boolean {
        return commitOnce(answerClaim, tokenRef.current, fn);
    }

    async function say(texts: string[], opts: BubbleOpts & { user?: string } = {}): Promise<boolean> {
        const i = indexRef.current;
        const token = tokenRef.current;
        if (opts.user) append([{ node: i, from: 'user', text: opts.user, sensitive: opts.sensitive }]);
        if (texts.length === 0) return true;
        setDockLocked(true);
        const ok = await typeBubbles(token, i, texts, true);
        if (ok) setDockLocked(false);
        return ok;
    }

    function setBusy(value: boolean) {
        setBusyState(value);
        setDockLocked(value);
    }

    function jumpTo(nodeId: string) {
        const target = flow.findIndex((n) => n.id === nodeId);
        if (target < 0) return;
        editRef.current = null;
        goTo(target, true);
    }

    // Alle Aktionen an den Besuch gebunden, in dem das Widget gerendert wurde
    const currentVisit = () => tokenRef.current;
    const ctx: AskCtx = {
        variant,
        state: store,
        set: bindToVisit(visit, currentVisit, (p: Parameters<AskCtx['set']>[0]) => {
            setStore(typeof p === 'function' ? p(useOnboardingStore.getState()) : p);
        }, undefined),
        commit: bindToVisit(visit, currentVisit, commit, false),
        answer: bindToVisit(visit, currentVisit, answer, undefined),
        t,
        rt,
        setLocal: bindToVisit(visit, currentVisit, setLocal, undefined),
        say: bindToVisit(visit, currentVisit, say, Promise.resolve(false)),
        setBusy: bindToVisit(visit, currentVisit, setBusy, undefined),
        jumpTo: bindToVisit(visit, currentVisit, jumpTo, undefined),
    };

    // ── screen-Kontext (wie OnboardingProgressWrapper) ───────────────────

    async function finishOnboarding() {
        if (preContinueRef.current || isFinishingRef.current) return;
        isFinishingRef.current = true;
        setIsFinishing(true);
        try {
            await onFinish(localRef.current, { setLocal, jumpTo });
        } finally {
            isFinishingRef.current = false;
            setIsFinishing(false);
        }
    }

    function screenNext() {
        if (preContinueRef.current || isFinishingRef.current) return;
        const i = indexRef.current;
        const n = flow[i];
        if (n.kind !== 'screen') return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (n.preContinue) {
            preContinueRef.current = true;
            setScreenLoading(true);
            n.preContinue()
                .catch(() => {})
                .finally(() => {
                    preContinueRef.current = false;
                    setScreenLoading(false);
                    if (indexRef.current === i) advanceFrom(i);
                });
        } else {
            advanceFrom(i);
        }
    }

    const boundScreenNext = bindToVisit(visit, currentVisit, screenNext, undefined);

    const controlValue = {
        currentIndex: index,
        canContinue,
        setCanContinue,
        setOnDisabledPress: (fn: () => void) => { onDisabledPressRef.current = fn; },
        // An den Screen-Besuch gebunden: ein verspäteter Timer (ReferralCodeStep)
        // oder Doppel-Tipp schaltet nicht den NÄCHSTEN Screen weiter
        nextStep: boundScreenNext,
        finishOnboarding,
        visionDescription,
        setVisionDescription,
    };

    // Android-Zurück-Taste = Zurück-Pfeil; ohne Ziel schließt der Plan-Chat, sonst Standardverhalten
    const hardwareBackRef = useRef<() => boolean>(() => false);
    hardwareBackRef.current = () => {
        if (isFinishingRef.current || preContinueRef.current) return true;
        const i = indexRef.current;
        if (flow[i]?.chapter == null) return false;
        if (backTargetOf(i, currentRuntime(), useOnboardingStore.getState()) >= 0) {
            back();
            return true;
        }
        if (onClose) {
            onClose();
            return true;
        }
        return false;
    };
    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => hardwareBackRef.current());
        return () => sub.remove();
    }, []);

    // ── Render ───────────────────────────────────────────────────────────

    const backTarget = backTargetOf(index, rt, store);
    const header = node.chapter ? (
        <ChapterProgress
            chapter={node.chapter}
            fraction={chapterFraction(metas, index, store)}
            title={title(node, t)}
            // Während Speichern + Generierung kein Schließen (sonst Plan halb gespeichert)
            onClose={isFinishing ? undefined : onClose}
            segments={progressSegments}
            onBack={backTarget >= 0 && !isFinishing ? back : undefined}
        />
    ) : null;

    if (node.kind === 'screen') {
        const StepComponent = node.component;
        const showContinue = node.showContinueButton ?? true;
        const isBusy = screenLoading || isFinishing;
        return (
            <OnboardingControlContext.Provider value={controlValue}>
                <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
                    {header}
                    <View key={`${node.id}-${visit}`} style={styles.screen}>
                        <StepComponent />
                    </View>
                    {showContinue ? (
                        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
                            {isBusy ? (
                                <View style={styles.busyButton}><ActivityIndicator color="white" /></View>
                            ) : (
                                <GradientButton
                                    label={node.continueButtonText?.(t) ?? t('onboarding.btn_continue')}
                                    disabled={!canContinue}
                                    onPress={boundScreenNext}
                                />
                            )}
                        </View>
                    ) : null}
                </View>
            </OnboardingControlContext.Provider>
        );
    }

    // Avatar nur an der ersten Blase einer Coach-Folge
    // Hinweis einmal unter der ersten änderbaren Antwort
    const editable = (e: Entry) => e.from === 'user' && variant === 'chat' && flow[e.node]?.kind === 'ask'
        && flow[e.node].chapter !== null && flow[e.node].edit !== false && e.node < index;
    const hintKey = transcript.find(editable)?.key;
    const bubbles = transcript.map((e, i) => {
        const prev = transcript[i - 1];
        const showAvatar = e.from === 'coach' && (!prev || prev.from !== 'coach');
        const bubble = (
            <ChatBubble
                key={e.key}
                from={e.from}
                text={e.text}
                showAvatar={showAvatar}
                onPress={editable(e) && !isFinishing ? () => editAt(e.node) : undefined}
                hint={e.key === hintKey ? t('chat_onboarding.edit_hint') : undefined}
            />
        );
        return e.sensitive ? <NoCapture key={e.key}>{bubble}</NoCapture> : bubble;
    });

    return (
        <OnboardingControlContext.Provider value={controlValue}>
            <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
                {header}
                <KeyboardAvoidingView behavior="padding" style={styles.flex}>
                    <ScrollView
                        ref={scrollRef}
                        style={styles.flex}
                        // Ohne Dock reicht der Verlauf bis an den Rand → Tipp-Blase nicht unter die Android-Navigationsleiste
                        contentContainerStyle={[styles.transcript, !dockOpen && { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
                        // Dock geht auf / Tastatur kommt → Verlauf wird kleiner, letzte Blase bleibt sichtbar
                        onLayout={() => scrollRef.current?.scrollToEnd({ animated: false })}
                    >
                        {bubbles}
                        {typing || busy ? <TypingDots /> : null}
                    </ScrollView>
                    {dockOpen ? (
                        <Animated.View
                            key={`${node.id}-${visit}`}
                            entering={FadeIn.duration(220)}
                            style={[
                                styles.dock,
                                { paddingBottom: Math.max(insets.bottom, 12) + 8 },
                                dockLocked && styles.dockLocked,
                            ]}
                        >
                            <ScrollView
                                style={{ maxHeight: windowHeight * (node.dock?.maxHeight ?? 0.5) }}
                                scrollEnabled={node.dock?.scroll ?? true}
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                                bounces={false}
                            >
                                {node.render(ctx)}
                            </ScrollView>
                        </Animated.View>
                    ) : null}
                </KeyboardAvoidingView>
            </View>
        </OnboardingControlContext.Provider>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: Colors.dark.background,
    },
    flex: { flex: 1 },
    screen: { flex: 1 },
    transcript: {
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 12,
        gap: 8,
    },
    dock: {
        paddingHorizontal: 16,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: Colors.dark.borderDivider,
        backgroundColor: Colors.dark.background,
    },
    // Während der Coach tippt: sichtbar, aber nicht bedienbar
    dockLocked: { opacity: 0.45, pointerEvents: 'none' },
    footer: { paddingHorizontal: 20, paddingTop: 12 },
    busyButton: {
        paddingVertical: 16,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.dark.surface,
    },
});
