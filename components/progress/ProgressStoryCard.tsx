import { JempText } from '@/components/jemp-text';
import { STORY_CARD_WIDTH, STORY_MUTED, StoryCardShell } from '@/components/share/StoryCardShell';
import { Cyan, Electric, GRADIENT, GradientMid } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

// Story-Karte des Fortschritt-Tabs: Score mit Tier und Zuwachs, Verlauf als
// statische Kurve (die animierte Sparkline würde beim Abgreifen mitten in der
// Animation hängen), darunter Säulen (Gesamt) bzw. Tests (eine Säule).

export type ProgressStoryRow = { label: string; value: string; /** 0–1, nur Säulen */ bar?: number; change?: string | null };

export type ProgressStoryCardProps = {
    label: string;
    score: number;
    tier: { label: string; color: string } | null;
    /** z. B. „+6 · 3M" — null ohne Zuwachs */
    gain: string | null;
    series: number[];
    rows: ProgressStoryRow[];
};

const PAD = 22;
const CHART_W = STORY_CARD_WIDTH - 2 * PAD;
const CHART_H = 56;

function chartPaths(values: number[]) {
    if (values.length < 2) return null;
    const min = Math.min(...values) - 2;
    const max = Math.max(...values) + 2;
    const pts = values.map((v, i) => ({
        x: (i / (values.length - 1)) * CHART_W,
        y: 4 + (1 - (v - min) / (max - min || 1)) * (CHART_H - 8),
    }));
    const line = pts.reduce((acc, p, i) => {
        if (i === 0) return `M ${p.x} ${p.y}`;
        const prev = pts[i - 1];
        const dx = (p.x - prev.x) / 3;
        return `${acc} C ${prev.x + dx} ${prev.y}, ${p.x - dx} ${p.y}, ${p.x} ${p.y}`;
    }, '');
    return { line, area: `${line} L ${CHART_W} ${CHART_H} L 0 ${CHART_H} Z` };
}

export function ProgressStoryCard({ label, score, tier, gain, series, rows }: ProgressStoryCardProps) {
    const chart = chartPaths(series);
    return (
        <StoryCardShell>
            <View style={styles.head}>
                <JempText type="caption" color={STORY_MUTED} style={styles.label}>{label.toUpperCase()}</JempText>
                <View style={styles.scoreRow}>
                    <JempText type="hero" color="#ffffff" style={styles.score}>{String(score)}</JempText>
                    <View style={styles.scoreMeta}>
                        {tier && <JempText type="body-sm" color={tier.color} style={styles.tier}>{tier.label.toUpperCase()}</JempText>}
                        {gain && (
                            <View style={styles.gain}>
                                <Ionicons name="trending-up" size={13} color={Cyan[400]} />
                                <JempText type="caption" color={Cyan[400]}>{gain}</JempText>
                            </View>
                        )}
                    </View>
                </View>
            </View>

            {chart && (
                <Svg width={CHART_W} height={CHART_H}>
                    <Defs>
                        <SvgGradient id="storyArea" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={GradientMid} stopOpacity={0.35} />
                            <Stop offset="1" stopColor={GradientMid} stopOpacity={0} />
                        </SvgGradient>
                        <SvgGradient id="storyLine" x1="0" y1="0" x2="1" y2="0">
                            <Stop offset="0" stopColor={Cyan[500]} />
                            <Stop offset="1" stopColor={Electric[500]} />
                        </SvgGradient>
                    </Defs>
                    <Path d={chart.area} fill="url(#storyArea)" />
                    <Path d={chart.line} stroke="url(#storyLine)" strokeWidth={2.5} fill="none" strokeLinecap="round" />
                </Svg>
            )}

            {rows.length > 0 && (
                <View style={styles.rows}>
                    {rows.map(r => (
                        <View key={r.label} style={styles.row}>
                            <JempText type="body-sm" color="#ffffff" numberOfLines={1} style={styles.rowLabel}>{r.label}</JempText>
                            {r.bar !== undefined ? (
                                <View style={styles.track}>
                                    <LinearGradient
                                        colors={GRADIENT}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={[styles.bar, { width: `${Math.round(Math.min(1, Math.max(0, r.bar)) * 100)}%` }]}
                                    />
                                </View>
                            ) : r.change ? (
                                <JempText type="caption" color={Cyan[400]}>{r.change}</JempText>
                            ) : null}
                            <JempText type="body-sm" color="#ffffff" style={styles.rowValue}>{r.value}</JempText>
                        </View>
                    ))}
                </View>
            )}
        </StoryCardShell>
    );
}

const styles = StyleSheet.create({
    head: { gap: 2 },
    label: { letterSpacing: 0.5 },
    scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    score: { fontVariant: ['tabular-nums'], letterSpacing: -1.5 },
    scoreMeta: { gap: 4 },
    tier: { letterSpacing: 1, fontWeight: '700' },
    gain: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    rows: {
        gap: 10, paddingTop: 16,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.15)',
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowLabel: { flex: 1 },
    track: { width: 96, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
    bar: { height: 6, borderRadius: 3 },
    rowValue: { minWidth: 28, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
