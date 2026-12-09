import { JempText } from '@/components/jemp-text';
import { GradientMid } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
    Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

/** Pulsierender Ring um das Teilen-Icon, solange der Hinweis offen ist. */
export function ShareHintPulse() {
    const pulse = useSharedValue(0);
    useEffect(() => {
        pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) }), -1, false);
    }, [pulse]);
    const style = useAnimatedStyle(() => ({
        opacity: 0.6 * (1 - pulse.value),
        transform: [{ scale: 1 + pulse.value * 0.7 }],
    }));
    return <Animated.View pointerEvents="none" style={[styles.pulse, style]} />;
}

/**
 * Sprechblase unter dem Teilen-Icon der Score-Karte, beim ersten Öffnen des
 * Tabs. Wippt leicht, Tipp darauf schließt sie für immer.
 */
export function ShareHintBubble({ onDismiss }: { onDismiss: () => void }) {
    const { t } = useTranslation();
    const bob = useSharedValue(0);
    useEffect(() => {
        bob.value = withRepeat(withSequence(
            withTiming(-4, { duration: 700, easing: Easing.inOut(Easing.sin) }),
            withTiming(0, { duration: 700, easing: Easing.inOut(Easing.sin) }),
        ), -1, false);
    }, [bob]);
    const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));

    return (
        <Animated.View entering={FadeIn.duration(300).delay(900)} exiting={FadeOut.duration(200)} style={styles.bubbleWrap}>
            <Animated.View style={bobStyle}>
                <View style={styles.arrow} />
                <Pressable onPress={onDismiss} accessibilityRole="button" style={styles.bubble}>
                    <Ionicons name="logo-instagram" size={18} color="#ffffff" />
                    <View style={styles.text}>
                        <JempText type="body-sm" color="#ffffff" style={styles.title}>{t('progress_share.hint_title')}</JempText>
                        <JempText type="caption" color="rgba(255,255,255,0.85)">{t('progress_share.hint_body')}</JempText>
                    </View>
                    <Ionicons name="close" size={16} color="rgba(255,255,255,0.85)" />
                </Pressable>
            </Animated.View>
        </Animated.View>
    );
}

const ICON = 36;

const styles = StyleSheet.create({
    pulse: {
        position: 'absolute', top: 0, left: 0, width: ICON, height: ICON, borderRadius: ICON / 2,
        borderWidth: 2, borderColor: GradientMid,
    },
    bubbleWrap: { position: 'absolute', top: 12 + ICON + 6, right: 8, zIndex: 2, maxWidth: 260 },
    arrow: {
        alignSelf: 'flex-end', marginRight: 14, width: 12, height: 12,
        backgroundColor: GradientMid, transform: [{ rotate: '45deg' }], marginBottom: -6,
    },
    bubble: {
        flexDirection: 'row', alignItems: 'center', gap: 10,
        backgroundColor: GradientMid, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12,
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 8,
    },
    text: { flexShrink: 1, gap: 1 },
    title: { fontWeight: '700' },
});
