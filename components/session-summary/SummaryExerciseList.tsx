import { JempText } from '@/components/jemp-text';
import { Collapsible } from '@/components/session-logger/Collapsible';
import { ProgressRing } from '@/components/session-logger/ProgressRing';
import { isContentBlock } from '@/constants/blocks';
import { Colors, GradientMid, Neutral } from '@/constants/theme';
import { blockTypeLabelKey } from '@/helpers/block-label';
import { exerciseThumbnailUrl } from '@/helpers/exercise-storage';
import { performedLoadUnit } from '@/helpers/format';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

type PerformedSet = {
    set_number: number;
    side: string | null;
    performed_reps: number | null;
    performed_load_value: number | null;
    performed_duration_seconds: number | null;
};

type SummaryExercise = {
    id: string;
    target_sets: number | null;
    target_load_type: string | null;
    exercise: { name: string; thumbnail_storage_path: string | null; category: { slug: string } | null };
    performed_sets: PerformedSet[];
};

type SummaryBlock = {
    id: string;
    block_type: { slug: string } | null;
    exercises: SummaryExercise[];
};

const doneSets = (ex: SummaryExercise) => new Set(ex.performed_sets.map(s => s.set_number)).size;

/**
 * Alle Übungen und Sätze der Session — zugeklappt, weil Ring, Vergleich und
 * Highlights das Ergebnis schon zeigen. Aufgeklappt sieht die Liste aus wie
 * die laufende Einheit: Blöcke mit Leiste, Übungszeilen mit Ring, Sätze beim
 * Antippen. Hier nur zum Nachlesen.
 */
export function SummaryExerciseList({ blocks }: { blocks: SummaryBlock[] }) {
    const { t, i18n } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const [open, setOpen] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const num = (n: number) => (i18n.language.toLowerCase().startsWith('de') ? String(n).replace('.', ',') : String(n));

    function setValue(ex: SummaryExercise, set: PerformedSet): string {
        if (set.performed_duration_seconds != null) return `${set.performed_duration_seconds} s`;
        const unit = performedLoadUnit(ex.target_load_type as never);
        const reps = set.performed_reps != null ? String(set.performed_reps) : '–';
        return set.performed_load_value != null && unit !== ''
            ? `${num(set.performed_load_value)} ${unit} × ${reps}`
            : `${reps} ${t('ui.reps')}`;
    }

    return (
        <View style={styles.root}>
            <Pressable
                onPress={() => setOpen(v => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                style={[styles.toggle, { backgroundColor: theme.surface }]}
            >
                <JempText type="button" style={styles.toggleLabel}>{t('summary.all_exercises' as any)}</JempText>
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textMuted} />
            </Pressable>

            {open && (
                <Animated.View entering={FadeInDown.duration(260)} style={styles.blocks}>
                    {blocks.map((block, index) => {
                        const slug = block.block_type?.slug;
                        const isMain = isContentBlock(slug);
                        const accent = isMain ? GradientMid : Neutral[7];
                        const labelKey = blockTypeLabelKey(slug, block.exercises.map(ex => ex.exercise?.category?.slug));
                        const label = labelKey ? t(labelKey as never) : `Block ${index + 1}`;
                        const done = block.exercises.filter(ex => ex.performed_sets.length > 0).length;

                        return (
                            <View key={block.id} style={styles.block}>
                                <View style={[styles.rail, { backgroundColor: accent }]} />
                                <View style={styles.body}>
                                    <View style={styles.header}>
                                        <JempText type="button" color={isMain ? accent : theme.textMuted}>
                                            {String(label).toUpperCase()}
                                        </JempText>
                                        <JempText
                                            type="caption"
                                            color={done === block.exercises.length ? accent : theme.textMuted}
                                            style={styles.counter}
                                        >
                                            {done}/{block.exercises.length}
                                        </JempText>
                                    </View>

                                    {block.exercises.map(ex => {
                                        const sets = doneSets(ex);
                                        const planned = Math.max(ex.target_sets ?? 0, sets);
                                        const skipped = sets === 0;
                                        const expanded = expandedId === ex.id;
                                        const thumbUrl = exerciseThumbnailUrl(ex.exercise.thumbnail_storage_path);
                                        return (
                                            <View key={ex.id}>
                                                <Pressable
                                                    style={styles.row}
                                                    disabled={skipped}
                                                    onPress={() => setExpandedId(expanded ? null : ex.id)}
                                                >
                                                    <ProgressRing
                                                        size={52}
                                                        progress={planned > 0 ? sets / planned : 0}
                                                        color={GradientMid}
                                                        trackColor={theme.borderCard}
                                                    >
                                                        <Image
                                                            source={thumbUrl ? { uri: thumbUrl } : require('@/assets/images/splash-icon.png')}
                                                            style={[styles.thumb, { backgroundColor: theme.surface }, skipped && styles.skipped]}
                                                            contentFit="cover"
                                                        />
                                                    </ProgressRing>
                                                    <View style={styles.info}>
                                                        <JempText
                                                            type="body-l"
                                                            numberOfLines={2}
                                                            color={skipped ? theme.textMuted : expanded ? GradientMid : theme.text}
                                                        >
                                                            {ex.exercise.name}
                                                        </JempText>
                                                        <JempText type="caption" color={theme.textSubtle}>
                                                            {skipped
                                                                ? t('summary.skipped' as any)
                                                                : t('logger.sets_progress' as any, { logged: sets, planned })}
                                                        </JempText>
                                                    </View>
                                                    {!skipped && (
                                                        <Ionicons
                                                            name={expanded ? 'chevron-down' : 'chevron-forward'}
                                                            size={20}
                                                            color={expanded ? GradientMid : theme.textMuted}
                                                        />
                                                    )}
                                                </Pressable>

                                                <Collapsible open={expanded}>
                                                    <View style={styles.sets}>
                                                        {ex.performed_sets.map((set, i) => (
                                                            <View key={i} style={styles.setRow}>
                                                                <JempText type="caption" color={theme.textMuted} style={styles.setLabel}>
                                                                    {set.set_number}
                                                                    {set.side && set.side !== 'bilateral' ? ` ${set.side === 'left' ? 'L' : 'R'}` : ''}
                                                                </JempText>
                                                                <View style={[styles.pill, { borderColor: theme.borderCard, backgroundColor: theme.surface }]}>
                                                                    <JempText type="body-l" style={styles.pillValue}>{setValue(ex, set)}</JempText>
                                                                </View>
                                                            </View>
                                                        ))}
                                                    </View>
                                                </Collapsible>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        );
                    })}
                </Animated.View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 24 },
    toggle: { flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: 26, paddingHorizontal: 20 },
    toggleLabel: { flex: 1 },
    blocks: { gap: 28 },
    block: { flexDirection: 'row', gap: 12 },
    rail: { width: 3, borderRadius: 2 },
    body: { flex: 1, gap: 4 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    counter: { marginLeft: 'auto', fontVariant: ['tabular-nums'] },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
    thumb: { width: 44, height: 44, borderRadius: 22 },
    skipped: { opacity: 0.4 },
    info: { flex: 1, gap: 1 },
    sets: { gap: 8, paddingBottom: 14, paddingLeft: 4 },
    setRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    setLabel: { width: 30, fontVariant: ['tabular-nums'] },
    pill: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 18, justifyContent: 'center' },
    pillValue: { fontVariant: ['tabular-nums'] },
});
