import { JempText } from '@/components/jemp-text';
import { isContentBlock } from '@/constants/blocks';
import { CATEGORY_SVG_ICONS } from '@/constants/category-icons';
import { Colors, GradientMid, Neutral } from '@/constants/theme';
import { blockTypeLabelKey } from '@/helpers/block-label';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { blockCounter } from '@/lib/session-progress';
import type { SessionDetail } from '@/queries/use-session-detail-query';
import { useActiveSessionStore } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

/**
 * Ein Block der Einheit als abgesetzte Gruppe (Spec §4.2): durchgehende
 * Leiste links + Überschrift mit Fokus-Kategorie und Zähler. Trainingsblöcke
 * tragen die Akzentfarbe, Warm-up/Cooldown sind zurückgenommen — so bleibt
 * auch beim schnellen Scrollen erkennbar, wo man ist.
 */
export function BlockSection({ block, index, exercises, children }: {
    block: SessionDetail['blocks'][number];
    index: number;
    exercises: FlatExercise[];
    children: ReactNode;
}) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const pendingSets = useActiveSessionStore(s => s.pendingSets);

    const slug = block.block_type?.slug;
    const isMain = isContentBlock(slug);
    const accent = isMain ? GradientMid : Neutral[7];

    const labelKey = blockTypeLabelKey(slug, block.exercises.map(ex => ex.exercise?.category?.slug));
    const label = labelKey ? t(labelKey as never) : `Block ${index + 1}`;
    const categorySlug = isMain ? block.focused_category?.slug : undefined;
    const CategoryIcon = categorySlug ? CATEGORY_SVG_ICONS[categorySlug] : undefined;

    const { done, total } = blockCounter(exercises, pendingSets);

    return (
        <View style={styles.root}>
            <View style={[styles.rail, { backgroundColor: accent }]} />
            <View style={styles.body}>
                <View style={styles.header}>
                    <JempText type="button" color={isMain ? accent : theme.textMuted}>{String(label).toUpperCase()}</JempText>
                    {categorySlug && (
                        <View style={styles.category}>
                            {CategoryIcon && <CategoryIcon width={13} height={13} color={theme.textMuted} />}
                            <JempText type="caption" color={theme.textMuted}>{t(`category.${categorySlug}` as never)}</JempText>
                        </View>
                    )}
                    <JempText
                        type="caption"
                        color={done === total ? accent : theme.textMuted}
                        style={styles.counter}
                    >
                        {done}/{total}
                    </JempText>
                </View>
                {children}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flexDirection: 'row', gap: 12 },
    rail: { width: 3, borderRadius: 2 },
    body: { flex: 1, gap: 4 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    category: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    counter: { marginLeft: 'auto', fontVariant: ['tabular-nums'] },
});
