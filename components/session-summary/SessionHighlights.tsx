import { JempText } from '@/components/jemp-text';
import { Colors, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { Highlight, Milestone } from '@/lib/session-highlights';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

const WARNING = '#E0A030';

/** Highlights: bester Satz je Übung, übertroffene Bestwerte als Meilenstein vorneweg. */
export function SessionHighlights({ highlights, onMilestonePress }: {
    highlights: Highlight[];
    /** Tipp auf ein Abzeichen — der User kann den Bestwert verwerfen */
    onMilestonePress: (milestone: Milestone, exerciseName: string) => void;
}) {
    const { t, i18n } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    if (highlights.length === 0) return null;

    const num = (n: number) => (i18n.language.toLowerCase().startsWith('de') ? String(n).replace('.', ',') : String(n));

    function milestoneLabel(m: Milestone): string {
        if (m.suspect) return t('summary.milestone_suspect' as any);
        if (m.kind === 'weight') return t('summary.milestone_weight' as any, { delta: num(m.delta) });
        if (m.kind === 'reps') return t('summary.milestone_reps' as any, { delta: m.delta });
        return t('summary.milestone_est_1rm' as any, { value: num(m.value), delta: num(m.delta) });
    }

    return (
        <View style={styles.root}>
            <JempText type="h2">{t('summary.highlights_title' as any)}</JempText>
            <View>
                {highlights.map((h, i) => {
                    const top = h.top.kind === 'load'
                        ? `${num(h.top.loadKg)} kg${h.top.reps ? ` × ${h.top.reps}` : ''}`
                        : h.top.kind === 'reps'
                            ? `${h.top.reps} ${t('ui.reps')}`
                            : `${h.top.seconds} s`;
                    const detail = [
                        `${h.sets} ${t('ui.sets')}`,
                        h.reps > 0 ? `${h.reps} ${t('ui.reps')}` : null,
                    ].filter(Boolean).join(' · ');
                    return (
                        <View
                            key={`${h.exerciseId}-${i}`}
                            style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.borderDivider }]}
                        >
                            <View style={styles.info}>
                                <JempText type="body-l" numberOfLines={2}>{h.name}</JempText>
                                <JempText type="caption" color={theme.textMuted}>{detail}</JempText>
                                {h.milestone && (
                                    <Pressable
                                        hitSlop={8}
                                        onPress={() => onMilestonePress(h.milestone!, h.name)}
                                        style={[styles.badge, { backgroundColor: `${h.milestone.suspect ? WARNING : GradientMid}26` }]}
                                    >
                                        <Ionicons
                                            name={h.milestone.suspect ? 'alert-circle' : 'trophy'}
                                            size={12}
                                            color={h.milestone.suspect ? WARNING : GradientMid}
                                        />
                                        <JempText type="caption" color={h.milestone.suspect ? WARNING : GradientMid}>
                                            {milestoneLabel(h.milestone)}
                                        </JempText>
                                    </Pressable>
                                )}
                            </View>
                            <JempText type="h2" color={h.milestone && !h.milestone.suspect ? GradientMid : theme.text} style={styles.top}>{top}</JempText>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
    info: { flex: 1, gap: 3 },
    badge: {
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5,
        height: 24, borderRadius: 12, paddingHorizontal: 10, marginTop: 4,
    },
    top: { fontVariant: ['tabular-nums'] },
});
