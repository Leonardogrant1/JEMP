import { Cyan, Electric } from '@/constants/theme';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

type Spark = { id: number; x: number; drift: number; size: number; delay: number; duration: number; color: string };

/** Fester Pseudo-Zufall 0–1 je Funke und Eigenschaft — Render bleibt rein. */
function noise(id: number, salt: number): number {
    const v = Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453;
    return v - Math.floor(v);
}

function SparkDot({ spark, rise }: { spark: Spark; rise: number }) {
    const progress = useSharedValue(0);
    useEffect(() => {
        progress.value = withDelay(spark.delay, withRepeat(
            withTiming(1, { duration: spark.duration, easing: Easing.out(Easing.quad) }), -1, false,
        ));
    }, [progress, spark]);
    const style = useAnimatedStyle(() => ({
        opacity: progress.value < 0.15 ? progress.value / 0.15 : 1 - (progress.value - 0.15) / 0.85,
        transform: [
            { translateX: spark.x + spark.drift * progress.value },
            { translateY: -rise * progress.value },
        ],
    }));
    return (
        <Animated.View
            style={[styles.dot, { width: spark.size, height: spark.size, borderRadius: spark.size / 2, backgroundColor: spark.color }, style]}
        />
    );
}

/** Funken, die aus der Mitte nach oben steigen und verglühen — läuft in Schleife. */
export function Sparks({ width, rise, count = 14 }: { width: number; rise: number; count?: number }) {
    const sparks = useMemo<Spark[]>(() => Array.from({ length: count }, (_, id) => ({
        id,
        x: (noise(id, 1) - 0.5) * width,
        drift: (noise(id, 2) - 0.5) * 30,
        size: 3 + noise(id, 3) * 3,
        delay: noise(id, 4) * 1800,
        duration: 1400 + noise(id, 5) * 1200,
        color: noise(id, 6) > 0.5 ? Cyan[400] : Electric[400],
    })), [count, width]);

    return (
        <View style={styles.root} pointerEvents="none">
            {sparks.map(spark => <SparkDot key={spark.id} spark={spark} rise={rise} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
    dot: { position: 'absolute' },
});
