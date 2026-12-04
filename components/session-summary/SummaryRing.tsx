import { Cyan, Electric } from '@/constants/theme';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Großer Ring der Zusammenfassung: zeichnet sich beim Erscheinen von oben im
 * Uhrzeigersinn bis zum Anteil der geschafften Sätze.
 */
export function SummaryRing({ size, strokeWidth = 6, progress, trackColor, delay = 0, children }: {
    size: number;
    strokeWidth?: number;
    /** 0–1 */
    progress: number;
    trackColor: string;
    delay?: number;
    children: ReactNode;
}) {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const drawn = useSharedValue(0);

    useEffect(() => {
        drawn.value = withDelay(delay, withTiming(Math.min(1, Math.max(0, progress)), {
            duration: 1100,
            easing: Easing.out(Easing.cubic),
        }));
    }, [progress, delay, drawn]);

    const arcProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - drawn.value) }));

    return (
        <View style={{ width: size, height: size }}>
            <Svg width={size} height={size} style={styles.svg}>
                <Defs>
                    <LinearGradient id="summaryRing" x1="0" y1="0" x2="1" y2="1">
                        <Stop offset="0" stopColor={Cyan[500]} />
                        <Stop offset="1" stopColor={Electric[500]} />
                    </LinearGradient>
                </Defs>
                <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
                <AnimatedCircle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke="url(#summaryRing)"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    animatedProps={arcProps}
                    fill="none"
                />
            </Svg>
            <View style={styles.center}>{children}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    // Start oben statt rechts
    svg: { transform: [{ rotate: '-90deg' }] },
    center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
