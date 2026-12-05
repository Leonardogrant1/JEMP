import { JempText } from '@/components/jemp-text';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { formatPulse, PULSE_METRICS, pulseValue, type PulseMetric, type SummaryStats } from '@/lib/session-summary-stats';
import type { SessionRepeat } from '@/queries/use-session-repeats-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Polyline } from 'react-native-svg';

const METRIC_LABEL: Record<PulseMetric, string> = {
    volume: 'logger.volume',
    sets: 'ui.sets',
    reps: 'summary.repetitions',
    topWeight: 'summary.top_weight',
};

/** Balken, der animiert auf seinen Anteil (0–1) fährt. */
function Bar({ fraction, highlighted, trackColor, fillColor }: {
    fraction: number;
    highlighted: boolean;
    trackColor: string;
    fillColor: string;
}) {
    const width = useSharedValue(0);
    useEffect(() => {
        width.value = withTiming(fraction, { duration: 600, easing: Easing.out(Easing.cubic) });
    }, [fraction, width]);
    const fillStyle = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
    return (
        <View style={[styles.barTrack, { backgroundColor: trackColor }]}>
            <Animated.View style={[styles.barFill, !highlighted && { backgroundColor: fillColor }, fillStyle]}>
                {highlighted && (
                    <LinearGradient
                        colors={[Cyan[500], Electric[500]]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={StyleSheet.absoluteFill}
                    />
                )}
            </Animated.View>
        </View>
    );
}

const CHART_HEIGHT = 120;
const CHART_PAD = 10;

/** Verlauf über die Durchgänge: Linie mit Punkten, der letzte (diese Session) hervorgehoben. */
function Trajectory({ values, mutedColor }: { values: number[]; mutedColor: string }) {
    const [width, setWidth] = useState(0);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const span = max - min || 1;
    const points = values.map((v, i) => ({
        x: CHART_PAD + (i / (values.length - 1)) * (width - 2 * CHART_PAD),
        // Gleiche Werte liegen als gerade Linie in der Mitte
        y: max === min ? CHART_HEIGHT / 2 : CHART_PAD + (1 - (v - min) / span) * (CHART_HEIGHT - 2 * CHART_PAD),
    }));
    return (
        <View style={styles.chart} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 && (
                <Svg width={width} height={CHART_HEIGHT}>
                    <Polyline
                        points={points.map(p => `${p.x},${p.y}`).join(' ')}
                        stroke={GradientMid}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        fill="none"
                    />
                    {points.map((p, i) => {
                        const last = i === points.length - 1;
                        return <Circle key={i} cx={p.x} cy={p.y} r={last ? 6 : 4} fill={last ? GradientMid : mutedColor} />;
                    })}
                </Svg>
            )}
        </View>
    );
}

/**
 * Vergleich mit dem letzten Durchgang derselben Einheit (zwei Balken im
 * selben Maßstab) und der Verlauf über die letzten Durchgänge.
 */
export function WorkoutPulse({ stats, repeats }: { stats: SummaryStats; repeats: SessionRepeat[] }) {
    const { t, i18n } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const [metric, setMetric] = useState<PulseMetric>('volume');

    const current = pulseValue(stats, metric);
    const previousStats = repeats.length > 0 ? repeats[repeats.length - 1].stats : null;
    const previous = previousStats ? pulseValue(previousStats, metric) : null;
    const scale = Math.max(current, previous ?? 0);
    const series = [...repeats.map(r => pulseValue(r.stats, metric)), current];
    const format = (v: number) => formatPulse(metric, v, i18n.language);

    return (
        <View style={styles.root}>
            <View style={styles.heading}>
                <JempText type="h2">{t('summary.pulse_title' as any)}</JempText>
                <JempText type="body-sm" color={theme.textMuted}>{t('summary.pulse_subtitle' as any)}</JempText>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
                {PULSE_METRICS.map(m => {
                    const active = m === metric;
                    return (
                        <Pressable
                            key={m}
                            onPress={() => setMetric(m)}
                            style={[styles.tab, active && { backgroundColor: theme.surface }]}
                        >
                            <JempText type="button" color={active ? theme.text : theme.textMuted}>
                                {t(METRIC_LABEL[m] as any)}
                            </JempText>
                        </Pressable>
                    );
                })}
            </ScrollView>

            <JempText type="h1" style={styles.value}>{format(current)}</JempText>

            <View style={styles.bars}>
                <View style={styles.barRow}>
                    <View style={styles.barLabels}>
                        <JempText type="body-sm" color={theme.textMuted}>{t('summary.previous' as any)}</JempText>
                        <JempText type="body-sm" color={theme.textMuted} style={styles.value}>
                            {previous !== null ? format(previous) : '–'}
                        </JempText>
                    </View>
                    <Bar
                        fraction={previous !== null && scale > 0 ? previous / scale : 0}
                        highlighted={false}
                        trackColor={theme.surface}
                        fillColor={theme.borderStrong}
                    />
                </View>
                <View style={styles.barRow}>
                    <View style={styles.barLabels}>
                        <JempText type="body-sm">{t('summary.this_session' as any)}</JempText>
                        <JempText type="body-sm" style={styles.value}>{format(current)}</JempText>
                    </View>
                    <Bar fraction={scale > 0 ? current / scale : 0} highlighted trackColor={theme.surface} fillColor={GradientMid} />
                </View>
            </View>

            <View style={styles.trajectoryHead}>
                <View style={styles.heading}>
                    <JempText type="h2">{t('summary.trajectory_title' as any)}</JempText>
                    <JempText type="body-sm" color={theme.textMuted}>
                        {t('summary.trajectory_subtitle' as any, { metric: t(METRIC_LABEL[metric] as any) })}
                    </JempText>
                </View>
                <View style={[styles.badge, { backgroundColor: `${GradientMid}26` }]}>
                    <JempText type="caption" color={GradientMid}>{series.length}</JempText>
                </View>
            </View>

            {series.length > 1 ? (
                <Trajectory values={series} mutedColor={theme.borderStrong} />
            ) : (
                <View style={styles.empty}>
                    <View style={[styles.emptyRing, { borderColor: `${GradientMid}66` }]}>
                        <View style={styles.emptyDot} />
                    </View>
                    <JempText type="body-l" style={styles.centerText}>{t('summary.trajectory_empty_title' as any)}</JempText>
                    <JempText type="body-sm" color={theme.textMuted} style={styles.centerText}>
                        {t('summary.trajectory_empty_text' as any)}
                    </JempText>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 18 },
    heading: { flex: 1, gap: 4 },
    tabs: { gap: 4 },
    tab: { height: 40, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    value: { fontVariant: ['tabular-nums'] },
    bars: { gap: 16 },
    barRow: { gap: 8 },
    barLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    barTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
    barFill: { height: 8, borderRadius: 4, overflow: 'hidden' },
    trajectoryHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 14 },
    badge: { minWidth: 36, height: 30, borderRadius: 15, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
    chart: { height: CHART_HEIGHT },
    empty: { alignItems: 'center', gap: 8, paddingVertical: 20, paddingHorizontal: 24 },
    emptyRing: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    emptyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: GradientMid },
    centerText: { textAlign: 'center' },
});
