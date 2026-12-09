import { JempText } from '@/components/jemp-text';
import { Cyan, Electric, GradientMid } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
    Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const HEIGHT = 56;
const STROKE = 2;
const DRAW_MS = 900;
const FILL_MS = 350;

/**
 * Teilen-Knopf (Session-Zusammenfassung, Assessment-Ergebnis): der Rand zeichnet sich von oben mittig im
 * Uhrzeigersinn ein (wie der Ring), danach füllt er sich in der Verlaufsmitte und
 * pulsiert einmal — damit er unter den Kennzahlen nicht untergeht.
 */
export function ShareButton({ label, onPress, delay, textColor, idleColor, borderColor }: {
    label: string;
    onPress: () => void;
    /** Start des Einzeichnens, nach dem Einblenden des Knopfs */
    delay: number;
    /** Text/Icon vor dem Füllen */
    textColor: string;
    idleColor: string;
    borderColor: string;
}) {
    const [width, setWidth] = useState(0);
    const drawn = useSharedValue(0);
    const filled = useSharedValue(0);
    const pulse = useSharedValue(1);

    useEffect(() => {
        if (width === 0) return;
        drawn.value = withDelay(delay, withTiming(1, { duration: DRAW_MS, easing: Easing.inOut(Easing.cubic) }));
        filled.value = withDelay(delay + DRAW_MS, withTiming(1, { duration: FILL_MS }));
        pulse.value = withDelay(delay + DRAW_MS, withSequence(
            withTiming(1.04, { duration: FILL_MS / 2 }),
            withTiming(1, { duration: FILL_MS }),
        ));
    }, [width, delay, drawn, filled, pulse]);

    // Pillen-Umriss ab oben mittig im Uhrzeigersinn, um die halbe Strichbreite eingerückt
    const s = STROKE / 2;
    const r = HEIGHT / 2;
    const path = `M ${width / 2} ${s} H ${width - r} A ${r - s} ${r - s} 0 0 1 ${width - r} ${HEIGHT - s} H ${r} A ${r - s} ${r - s} 0 0 1 ${r} ${s} Z`;
    const length = 2 * Math.max(0, width - 2 * r) + 2 * Math.PI * (r - s);

    const strokeProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }));
    const fillStyle = useAnimatedStyle(() => ({ opacity: filled.value }));
    const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

    return (
        <Animated.View style={pulseStyle}>
            <Pressable
                onPress={onPress}
                accessibilityRole="button"
                onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
                style={({ pressed }) => [styles.btn, { backgroundColor: idleColor, borderColor }, pressed && styles.pressed]}
            >
                <Content label={label} color={textColor} />
                {width > 0 && (
                    <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
                        <Defs>
                            <LinearGradient id="shareStroke" x1="0" y1="0" x2="1" y2="0">
                                <Stop offset="0" stopColor={Cyan[500]} />
                                <Stop offset="1" stopColor={Electric[500]} />
                            </LinearGradient>
                        </Defs>
                        <AnimatedPath
                            d={path}
                            stroke="url(#shareStroke)"
                            strokeWidth={STROKE}
                            strokeLinecap="round"
                            strokeDasharray={length}
                            animatedProps={strokeProps}
                            fill="none"
                        />
                    </Svg>
                )}
                <Animated.View style={[styles.fill, fillStyle]} pointerEvents="none">
                    <Content label={label} color="#ffffff" />
                </Animated.View>
            </Pressable>
        </Animated.View>
    );
}

function Content({ label, color }: { label: string; color: string }) {
    return (
        <View style={styles.content}>
            <Ionicons name="share-social-outline" size={20} color={color} />
            <JempText type="button" color={color}>{label}</JempText>
        </View>
    );
}

const styles = StyleSheet.create({
    btn: { height: HEIGHT, borderRadius: HEIGHT / 2, borderWidth: 1, overflow: 'hidden', justifyContent: 'center' },
    pressed: { opacity: 0.85 },
    content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: GradientMid, justifyContent: 'center' },
});
