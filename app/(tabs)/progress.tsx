import { JempText } from '@/components/jemp-text';
import { AssessmentRow } from '@/components/progress/assessment-row';
import { CategoryStatGrid } from '@/components/progress/category-stat-grid';
import { ProgressHeroCard } from '@/components/progress/progress-hero-card';
import { SpotlightGuide } from '@/components/guide/spotlight-guide';
import { ProgressStoryCard, type ProgressStoryRow } from '@/components/progress/ProgressStoryCard';
import { ShareStoryModal } from '@/components/share/ShareStoryModal';
import { useTabBarInset } from '@/components/tab-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { getCategoryLabelShort } from '@/constants/category-labels';
import { ALL_STAT_SLUGS, TIME_FRAMES } from '@/constants/progress-constants';
import { Colors, Cyan, Electric } from '@/constants/theme';
import { tierForScore } from '@/constants/tiers';
import { computeTrend, timeFrameToSince } from '@/helpers/progress-helpers';
import { displayMetricValue } from '@/helpers/units';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useGuide } from '@/hooks/use-guide';
import { useOverallScore } from '@/hooks/use-overall-score';
import { useCurrentUser } from '@/providers/current-user-provider';
import { useCategoryAssessmentsQuery } from '@/queries/use-category-assessments-query';
import { useUserCategoryHistoryQuery } from '@/queries/use-user-category-history-query';
import { overallSeries, pillarSourceStatus } from '@/lib/pillar-score';
import { usePillarWeightsQuery } from '@/queries/use-pillar-weights-query';
import { useUserCategoryLevelsQuery } from '@/queries/use-user-category-levels-query';
import { useDevToolsStore } from '@/stores/dev-tools-store';
import { useShareHintStore } from '@/stores/share-hint-store';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { TimeFrame } from '@/types/progress-types';
import { devLog } from '@/utils/dev-log';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Pressable, ScrollView,
    StyleSheet,
    View
} from 'react-native';
import Reanimated, { FadeInLeft, FadeOutLeft } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';


export default function ProgressScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const { profile } = useCurrentUser();
    const tabBarInset = useTabBarInset();

    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [timeFrame, setTimeFrame] = useState<TimeFrame>('3M');
    const [shareOpen, setShareOpen] = useState(false);
    const unitSystem = useUnitSystem();
    const setShareHintSeen = useShareHintStore((s) => s.setProgressHintSeen);
    const hideSparklineData = useDevToolsStore(s => s.hideSparklineData);
    const hideHistory = __DEV__ && hideSparklineData;

    const since = useMemo(() => timeFrameToSince(timeFrame), [timeFrame]);

    const { data: categoryLevels, isLoading: levelsLoading } = useUserCategoryLevelsQuery(profile?.id);
    const { data: historyData, isLoading: historyLoading } = useUserCategoryHistoryQuery(profile?.id, since);
    const { data: pillarWeights } = usePillarWeightsQuery(profile?.sport_id ?? null);
    const { data: assessmentEntries, isLoading: assessmentsLoading } = useCategoryAssessmentsQuery(
        profile?.id,
        selectedCategory !== 'all' ? selectedCategory : undefined,
        since,
    );
    const isLoading = levelsLoading || historyLoading;

    // Erst-Erklärung ersetzt den Teilen-Hinweis: gleiche Zielgruppe (Hinweis noch
    // nicht gesehen), der letzte Schritt zeigt aufs Teilen-Icon
    const shareHintHydrated = useShareHintStore((s) => s.hydrated);
    const shareHintSeen = useShareHintStore((s) => s.progressHintSeen);
    const [isFocused, setIsFocused] = useState(false);
    useFocusEffect(useCallback(() => {
        setIsFocused(true);
        return () => setIsFocused(false);
    }, []));
    const heroRef = useRef<View>(null);
    const timeframeRef = useRef<View>(null);
    const gridRef = useRef<View>(null);
    const shareRef = useRef<View>(null);
    const guide = useGuide('progress', {
        ready: !isLoading,
        focused: isFocused && !shareOpen,
        audience: shareHintHydrated ? !shareHintSeen : null,
    });
    const shareHintPending = shareHintHydrated && !shareHintSeen && !guide.eligible;

    const chartData = useMemo(() => {
        if (!historyData) return [];
        if (selectedCategory !== 'all') return historyData[selectedCategory] ?? [];

        // Gesamt-Score LIVE gewichtet via LOCF (Spec §4.7) — die persistierten
        // 'all'-Zeilen sind nur noch Fallback für Prä-Säulen-Historie.
        const points: { slug: string; level: number; recordedAt: string }[] = [];
        for (const [slug, slugPoints] of Object.entries(historyData)) {
            if (slug === 'all') continue;
            for (const p of slugPoints) points.push({ slug, level: p.score, recordedAt: p.recordedAt });
        }
        if (points.length > 0) {
            const effectiveWeights = pillarWeights && pillarWeights.length > 0
                ? pillarWeights
                : [...new Set(points.map((p) => p.slug))].map((slug) => ({ slug, weight: 1 }));
            return overallSeries(points, effectiveWeights).map((p) => ({ score: p.level, recordedAt: p.recordedAt }));
        }
        return historyData['all'] ?? [];
    }, [historyData, selectedCategory, pillarWeights]);

    const trend = useMemo(() => computeTrend(chartData), [chartData]);
    devLog('[progress] selectedCategory:', selectedCategory, '| chartData.length:', chartData.length, '| historyData keys:', Object.keys(historyData ?? {}));

    const overallScore = useOverallScore(profile?.id);

    const categoryTrends = useMemo(() => {
        const result: Record<string, number | null> = {};
        for (const slug of ALL_STAT_SLUGS) {
            result[slug] = computeTrend(historyData?.[slug] ?? []);
        }
        return result;
    }, [historyData]);

    // Retest-/Mess-CTA (Spec §5.4, Review I3): Status der gewählten Säule
    const selectedMeta = (categoryLevels as any)?.__meta?.[selectedCategory];
    const selectedStatus = selectedCategory !== 'all' && selectedMeta
        ? pillarSourceStatus(selectedMeta.source, selectedMeta.measuredAt, new Date())
        : selectedCategory !== 'all' ? 'estimated' : null;

    const heroLabel = selectedCategory === 'all'
        ? t('category.overall')
        : getCategoryLabelShort(selectedCategory, t);
    const heroScore = selectedCategory === 'all'
        ? overallScore
        : categoryLevels?.[selectedCategory] ?? null;
    const heroTier = selectedCategory === 'all' && heroScore !== null
        ? { label: t(tierForScore(heroScore).i18nKey), color: tierForScore(heroScore).color }
        : null;

    // Story-Karte: Gesamt → Säulen als Balken, eine Säule → ihre Tests.
    // Rückgänge werden nicht geteilt — Zuwachs nur, wenn es einer ist.
    const shareRows: ProgressStoryRow[] = selectedCategory === 'all'
        ? ALL_STAT_SLUGS
            .filter((slug) => !pillarWeights?.length || pillarWeights.some((w) => w.slug === slug))
            .flatMap((slug) => {
                const level = categoryLevels?.[slug];
                return typeof level === 'number'
                    ? [{ label: getCategoryLabelShort(slug, t), value: String(Math.round(level)), bar: level / 100 }]
                    : [];
            })
        : (assessmentEntries ?? []).slice(0, 4).map((entry) => {
            const latest = displayMetricValue(entry.latestValue, entry.unit, unitSystem);
            return {
                label: entry.name,
                value: `${latest.value.toLocaleString()} ${latest.unit ?? ''}`.trim(),
                change: !hideHistory && entry.percentChange !== null && entry.percentChange > 0 ? `+${entry.percentChange}%` : null,
            };
        });

    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>
            <View style={styles.headerSection}>
                <View style={styles.headerRow}>
                    <View style={styles.titleRow}>
                        {selectedCategory !== 'all' ? (
                            <Reanimated.View key="back" entering={FadeInLeft.duration(250)} exiting={FadeOutLeft.duration(150)}>
                                <Pressable onPress={() => setSelectedCategory('all')} hitSlop={12} style={styles.backBtn}>
                                    <Ionicons name="arrow-back" size={26} color={theme.text} />
                                </Pressable>
                            </Reanimated.View>
                        ) : (
                            <Reanimated.View key="title" entering={FadeInLeft.duration(250)} exiting={FadeOutLeft.duration(150)} style={styles.titleWrap}>
                                <JempText type="h1" style={styles.title} numberOfLines={1}>{t('ui.progress_title')}</JempText>
                            </Reanimated.View>
                        )}
                    </View>
                    <View ref={timeframeRef} collapsable={false} style={[styles.timeToggle, { backgroundColor: theme.surface }]}>
                        {TIME_FRAMES.map(tf => {
                            const active = tf === timeFrame;
                            return (
                                <Pressable
                                    key={tf}
                                    onPress={() => setTimeFrame(tf)}
                                    style={styles.timeBtn}
                                >
                                    {active && (
                                        <LinearGradient
                                            colors={[Cyan[500], Electric[500]]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={StyleSheet.absoluteFill}
                                        />
                                    )}
                                    <JempText type="button" color={active ? '#fff' : theme.textMuted}>
                                        {tf}
                                    </JempText>
                                </Pressable>
                            );
                        })}
                    </View>
                </View>
            </View>

            {isLoading ? (
                <View style={styles.scroll}>
                    <Skeleton height={250} borderRadius={20} />
                    {selectedCategory === 'all' ? (
                        <View style={styles.skeletonGrid}>
                            {Array.from({ length: 5 }).map((_, i) => (
                                <Skeleton key={i} width="48.25%" height={116} borderRadius={16} />
                            ))}
                        </View>
                    ) : (
                        <View style={styles.assessSection}>
                            {Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton key={i} height={92} borderRadius={14} />
                            ))}
                        </View>
                    )}
                </View>
            ) : (
                <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: tabBarInset }]} showsVerticalScrollIndicator={false}>
                    <View ref={heroRef} collapsable={false}>
                    <ProgressHeroCard
                        shareRef={shareRef}
                        label={heroLabel}
                        score={heroScore}
                        trend={hideHistory ? null : trend}
                        chartData={hideHistory ? [] : chartData}
                        emptyLabel={t('ui.progress_no_history')}
                        ctaLabel={t('ui.progress_empty_cta')}
                        onCtaPress={() => router.navigate('/(tabs)/assessments')}
                        tier={heroTier}
                        onShare={() => {
                            if (shareHintPending) {
                                setShareHintSeen();
                                trackerManager.track('share_hint_dismissed', { kind: 'progress', via: 'share' });
                            }
                            setShareOpen(true);
                        }}
                        shareHint={shareHintPending ? {
                            onDismiss: () => {
                                setShareHintSeen();
                                trackerManager.track('share_hint_dismissed', { kind: 'progress', via: 'bubble' });
                            },
                        } : null}
                    />
                    </View>

                    {selectedStatus && selectedStatus !== 'measured' && (
                        <Pressable
                            onPress={() => router.push('/(tabs)/assessments' as never)}
                            style={{ alignSelf: 'center', marginBottom: 12 }}
                        >
                            <JempText type="button" color={Cyan[500]}>
                                {t(selectedStatus === 'stale' ? 'score_source.cta_retest' : 'score_source.cta_measure')}
                            </JempText>
                        </Pressable>
                    )}
                    {selectedCategory === 'all' && (
                        <View ref={gridRef} collapsable={false}>
                        <CategoryStatGrid
                            levels={categoryLevels ?? {}}
                            trends={hideHistory ? {} : categoryTrends}
                            visibleSlugs={pillarWeights && pillarWeights.length > 0 ? pillarWeights.map((w) => w.slug) : undefined}
                            meta={(categoryLevels as any)?.__meta}
                            history={hideHistory ? {} : historyData ?? {}}
                            selected={selectedCategory}
                            onSelect={setSelectedCategory}
                        />
                        </View>
                    )}

                    {/* Assessments — only when a specific category is selected */}
                    {selectedCategory !== 'all' && (
                        <View style={styles.assessSection}>
                            <JempText type="h2">{t('ui.progress_assessments')}</JempText>
                            {assessmentsLoading ? (
                                Array.from({ length: 3 }).map((_, i) => (
                                    <Skeleton key={i} height={92} borderRadius={14} />
                                ))
                            ) : assessmentEntries && assessmentEntries.length > 0 ? (
                                assessmentEntries.map((entry, index) => (
                                    <AssessmentRow
                                        key={entry.assessmentId}
                                        entry={hideHistory
                                            ? { ...entry, history: [], percentChange: null, firstValue: null }
                                            : entry}
                                        categorySlug={selectedCategory}
                                        index={index}
                                    />
                                ))
                            ) : (
                                <View style={styles.assessEmpty}>
                                    <JempText type="caption" color={theme.textMuted}>
                                        {t('ui.progress_no_assessments')}
                                    </JempText>
                                </View>
                            )}
                        </View>
                    )}
                </ScrollView>
            )}

            {guide.visible ? (
                <SpotlightGuide
                    guide="progress"
                    steps={[
                        { id: 'intro', text: t('guide.progress_intro') },
                        { id: 'hero', text: t('guide.progress_hero'), target: heroRef },
                        { id: 'timeframe', text: t('guide.progress_timeframe'), target: timeframeRef },
                        { id: 'grid', text: t('guide.progress_grid'), target: gridRef },
                        { id: 'share', text: t('guide.progress_share'), target: shareRef },
                    ]}
                    onDone={() => {
                        guide.done();
                        // Teilen-Hinweis ist damit erledigt (letzter Schritt zeigt aufs Icon)
                        setShareHintSeen();
                    }}
                />
            ) : null}

            {heroScore !== null && (
                <ShareStoryModal
                    visible={shareOpen}
                    onClose={() => setShareOpen(false)}
                    title={t('progress_share.share')}
                    card={(
                        <ProgressStoryCard
                            label={heroLabel}
                            score={Math.round(heroScore)}
                            tier={heroTier}
                            gain={!hideHistory && trend !== null && trend > 0 ? `+${trend} · ${timeFrame}` : null}
                            series={hideHistory ? [] : chartData.map((p) => p.score)}
                            rows={shareRows}
                        />
                    )}
                    kind="progress"
                    trackProps={{ category: selectedCategory, time_frame: timeFrame }}
                />
            )}
        </SafeAreaView>
    );
}


const styles = StyleSheet.create({
    root: { flex: 1 },
    headerSection: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 40 },
    titleWrap: { flexShrink: 1 },
    backBtn: { marginLeft: -4 },
    title: { letterSpacing: -0.5, flexShrink: 1 },
    scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 20, paddingTop: 15 },
    // Wie category-stat-grid: space-between statt columnGap, sonst bricht das
    // 48.25%-Raster auf schmalen Geräten einspaltig.
    skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, justifyContent: 'space-between' },

    timeToggle: {
        flexDirection: 'row',
        borderRadius: 100,
        overflow: 'hidden',
        padding: 3,
        gap: 2,
    },
    timeBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 100,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },

    assessSection: { gap: 10 },
    assessEmpty: { paddingVertical: 20, alignItems: 'center' },
});
