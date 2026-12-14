import { CoachAvatar } from '@/components/chat-onboarding/chat-bubble';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { JempText } from '@/components/jemp-text';
import { Colors, GradientMid } from '@/constants/theme';
import {
    bubbleFits, bubblePlacement, dimRects, spotlightHole, type GuideId, type Rect,
} from '@/lib/spotlight-guide';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const DIM = 'rgba(0,0,0,0.72)';
const HOLE_RADIUS = 16;

export type GuideStepDef = {
    id: string;
    text: string;
    /** Ohne Ziel: Einleitung über voll abgedunkeltem Screen */
    target?: RefObject<View | null>;
};

/** finished = letzter Schritt bestätigt, secondary = Zweit-Aktion am Ende (z. B. „Später“), skipped = vorher abgebrochen */
export type GuideResult = 'finished' | 'secondary' | 'skipped';

type Props = {
    guide: GuideId;
    steps: GuideStepDef[];
    /** Primär-Button am letzten Schritt (Default „Alles klar“) */
    finalLabel?: string;
    /** Zweit-Aktion am letzten Schritt (Default: keine) */
    finalSecondaryLabel?: string;
    onDone: (result: GuideResult) => void;
};

/**
 * Erst-Erklärung im Stil des Chat-Coaches: Screen abgedunkelt, je ein Bereich
 * im Spotlight mit Coach-Blase. Schritte, deren Ziel nicht gerendert ist
 * (z. B. Teilen-Icon ohne Score), fallen beim Öffnen weg.
 */
export function SpotlightGuide({ guide, steps: allSteps, finalLabel, finalSecondaryLabel, onDone }: Props) {
    const { t } = useTranslation();
    const window = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const [steps] = useState(() => allSteps.filter((s) => !s.target || s.target.current != null));
    const [index, setIndex] = useState(0);
    // Messung gehört zu genau einem Schritt — beim Wechsel gilt sie erst nach dem neuen Messen
    const [measured, setMeasured] = useState<{ step: string; hole: Rect | null } | null>(null);
    const step = steps[index];
    const isLast = index === steps.length - 1;
    const hole = step && measured?.step === step.id ? measured.hole : null;

    useEffect(() => {
        if (!step) return;
        trackerManager.track('guide_step_viewed', { guide, step: step.id, step_index: index });
        const node = step.target?.current;
        if (!node) return;
        node.measureInWindow((x, y, width, height) => {
            setMeasured({ step: step.id, hole: width > 0 && height > 0 ? spotlightHole({ x, y, width, height }, window) : null });
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index]);

    if (!step) return null;

    function finish(result: GuideResult) {
        trackerManager.track('guide_completed', { guide, result, step: step.id, step_index: index });
        onDone(result);
    }

    function next() {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (isLast) finish('finished');
        else setIndex((i) => i + 1);
    }

    const primary = isLast
        ? finalLabel ?? t('guide.got_it')
        : !step.target ? t('guide.show_me') : t('guide.next');
    const secondary = isLast ? finalSecondaryLabel : t('guide.skip');

    // Blase neben das Ziel; ohne Ziel, oder wenn das Ziel fast den Screen füllt, unten
    const bubbleStyle = hole && bubbleFits(hole, window.height)
        ? bubblePlacement(hole, window.height) === 'below'
            ? { top: hole.y + hole.height + 16 }
            : { bottom: window.height - hole.y + 16 }
        : { bottom: insets.bottom + 32 };

    return (
        <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => finish('skipped')}>
            {hole ? (
                <>
                    {dimRects(hole, window).map((r, i) => (
                        <View key={i} style={[styles.dim, { left: r.x, top: r.y, width: r.width, height: r.height }]} />
                    ))}
                    <View
                        pointerEvents="none"
                        style={[styles.ring, { left: hole.x, top: hole.y, width: hole.width, height: hole.height }]}
                    />
                </>
            ) : (
                <View style={[StyleSheet.absoluteFill, styles.dimFull]} />
            )}

            <Animated.View key={step.id} entering={FadeInDown.duration(280)} style={[styles.bubbleWrap, bubbleStyle]}>
                <View style={styles.bubbleRow}>
                    <CoachAvatar />
                    <View style={styles.bubble}>
                        <JempText type="body-l" color={Colors.dark.text}>{step.text}</JempText>
                    </View>
                </View>
                <Animated.View entering={FadeIn.delay(150).duration(200)} style={styles.actions}>
                    <GradientButton label={primary} onPress={next} />
                    {secondary ? (
                        <Pressable
                            accessibilityRole="button"
                            onPress={() => finish(isLast ? 'secondary' : 'skipped')}
                            hitSlop={8}
                            style={styles.secondary}
                        >
                            <JempText type="body-sm" color={Colors.dark.textMuted}>{secondary}</JempText>
                        </Pressable>
                    ) : null}
                </Animated.View>
                {steps.length > 1 ? (
                    <View style={styles.dots}>
                        {steps.map((s, i) => (
                            <View key={s.id} style={[styles.dot, i === index && styles.dotActive]} />
                        ))}
                    </View>
                ) : null}
            </Animated.View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    dim: { position: 'absolute', backgroundColor: DIM },
    dimFull: { backgroundColor: DIM },
    ring: {
        position: 'absolute',
        borderRadius: HOLE_RADIUS,
        borderWidth: 2,
        borderColor: GradientMid,
    },
    bubbleWrap: {
        position: 'absolute',
        left: 16,
        right: 16,
        gap: 14,
    },
    bubbleRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
    },
    bubble: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 15,
        borderRadius: 18,
        borderBottomLeftRadius: 6,
        backgroundColor: Colors.dark.surface,
        borderWidth: 1,
        borderColor: Colors.dark.borderDivider,
    },
    actions: { gap: 10 },
    secondary: { alignSelf: 'center', paddingVertical: 4 },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
    dotActive: { width: 18, backgroundColor: GradientMid },
});
