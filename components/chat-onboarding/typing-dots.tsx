import { CoachAvatar } from '@/components/chat-onboarding/chat-bubble';
import { Colors } from '@/constants/theme';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    FadeIn,
    FadeOut,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';

const DOT_STAGGER = 160;

function Dot({ index }: { index: number }) {
    const progress = useSharedValue(0);

    useEffect(() => {
        progress.value = withDelay(
            index * DOT_STAGGER,
            withRepeat(
                withSequence(
                    withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) }),
                    withTiming(0, { duration: 320, easing: Easing.in(Easing.quad) }),
                    // Pause, damit die drei Punkte als Welle laufen
                    withTiming(0, { duration: DOT_STAGGER * 2 }),
                ),
                -1,
            ),
        );
        // Endlos-Animation beim Unmount stoppen
        return () => cancelAnimation(progress);
    }, [index, progress]);

    const style = useAnimatedStyle(() => ({
        opacity: 0.35 + progress.value * 0.65,
        transform: [{ translateY: -3 * progress.value }],
    }));

    return <Animated.View style={[styles.dot, style]} />;
}

// Coach-Blase mit drei pulsierenden Punkten, solange der Coach „schreibt"
export function TypingDots() {
    const { t } = useTranslation();
    return (
        <Animated.View
            entering={FadeIn.duration(200)}
            exiting={FadeOut.duration(120)}
            style={styles.row}
            accessibilityLabel={t('chat_onboarding.typing')}
            accessibilityLiveRegion="polite"
        >
            <CoachAvatar />
            <View style={styles.bubble}>
                {[0, 1, 2].map(i => <Dot key={i} index={i} />)}
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
    },
    bubble: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 15,
        paddingHorizontal: 16,
        borderRadius: 20,
        borderBottomLeftRadius: 6,
        backgroundColor: Colors.dark.surface,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: Colors.dark.textMuted,
    },
});
