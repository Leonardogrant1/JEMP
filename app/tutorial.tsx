import Logo from '@/assets/icons/logo.svg';
import { JempText } from '@/components/jemp-text';
import { CategoryChip, ModeChip, SessionChip } from '@/components/plan/SessionChip';
import { ProgressHeroCard } from '@/components/progress/progress-hero-card';
import { CATEGORY_SVG_ICONS } from '@/constants/category-icons';
import { getCategoryLabelShort } from '@/constants/category-labels';
import { DAY_NAMES, MONTHS } from '@/constants/date-constants';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { getISOWeek, getWeekDays } from '@/helpers/date-helpers';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useCurrentUser } from '@/providers/current-user-provider';
import { useTutorialStore } from '@/stores/tutorial-store';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Die Mocks spiegeln die echten Redesign-Komponenten (WeekStrip-Thumb,
// Session-Card mit Glass-Chips, Assessments-Tab), aber ohne Provider-Kopplung
const theme = Colors.dark;

// ─── Slide 1: Plan ────────────────────────────────────────────────────────────

const today = new Date();
const weekDays = getWeekDays(today);
const todayIndex = weekDays.findIndex(
    d => d.getDate() === today.getDate() && d.getMonth() === today.getMonth()
);
// Session-Punkte auf zwei Nicht-Heute-Tagen
const dotDays = [(todayIndex + 2) % 7, (todayIndex + 4) % 7];

function PlanMock() {
    const { t } = useTranslation();
    return (
        <View style={mock.planContainer}>
            <View style={mock.weekInfoRow}>
                <JempText type="body-sm" color={theme.textMuted}>
                    {MONTHS[today.getMonth()]} {today.getFullYear()}
                </JempText>
                <JempText type="body-sm" gradient color={theme.primary}>
                    Week {getISOWeek(today)}
                </JempText>
            </View>

            {/* WeekStrip-Optik: heute trägt den Gradient-Thumb */}
            <View style={mock.weekStrip}>
                {weekDays.map((day, i) => {
                    const isToday = i === todayIndex;
                    return (
                        <View key={i} style={[mock.dayTile, !isToday && { backgroundColor: theme.surface }]}>
                            {isToday && (
                                <LinearGradient
                                    colors={[Cyan[500], Electric[500]]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 0, y: 1 }}
                                    style={StyleSheet.absoluteFill}
                                />
                            )}
                            <JempText type="caption" style={mock.dayName} color={isToday ? 'rgba(255,255,255,0.7)' : theme.textMuted}>
                                {DAY_NAMES[i]}
                            </JempText>
                            <JempText type="h2" style={mock.dayNumber} color={isToday ? '#fff' : theme.text}>
                                {String(day.getDate())}
                            </JempText>
                            <View style={mock.dotSlot}>
                                {isToday
                                    ? <JempText type="caption" style={mock.todayLabel} color="rgba(255,255,255,0.7)">{t('ui.today')}</JempText>
                                    : dotDays.includes(i) && <View style={[mock.sessionDot, { backgroundColor: theme.primary }]} />}
                            </View>
                        </View>
                    );
                })}
            </View>

            {/* Session-Card-Optik: Foto, Overlay, Glass-Chips, Glow */}
            <View style={mock.cardGlow}>
                <View style={mock.sessionCard}>
                    <Image
                        source={require('@/assets/stock_images/explosive_push.jpg')}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                    />
                    <LinearGradient
                        colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.95)']}
                        locations={[0.15, 1]}
                        style={StyleSheet.absoluteFill}
                    />
                    <View style={mock.cardContent}>
                        <JempText type="h1" color="#fff">{t('tutorial.mock_session_title')}</JempText>
                        <View style={mock.metaRow}>
                            <SessionChip
                                icon={<Ionicons name="time-outline" size={12} color={GradientMid} />}
                                label="60 min"
                            />
                            <ModeChip mode="full" />
                            <CategoryChip slug="strength" />
                        </View>
                    </View>
                </View>
            </View>
        </View>
    );
}

// ─── Teste dich ─────────────────────────────────────────────────────

// Aufsteigende Fake-Historie im echten CategoryHistoryPoint-Format
const HERO_HISTORY = [58, 61, 60, 64, 67, 71, 74].map((score, i, all) => ({
    score,
    recordedAt: new Date(today.getTime() - (all.length - 1 - i) * 7 * 86400000).toISOString(),
}));

// Test → Fortschritt → Freischaltung: erledigter Test, Progress-Karte wie im
// Fortschritt-Tab, darunter der Freischalt-Hinweis
function AssessmentsMock() {
    const { t } = useTranslation();
    return (
        <View style={mock.assessContainer}>
            <View style={[mock.assessCard, { backgroundColor: theme.surface }]}>
                <LinearGradient
                    colors={[Cyan[500], Electric[500]]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={mock.circleFilled}
                >
                    <Ionicons name="checkmark" size={14} color="#fff" />
                </LinearGradient>
                <View style={mock.assessText}>
                    <JempText type="body-l" color={theme.text}>Vertical Jump</JempText>
                    <JempText type="body-sm" color={theme.textSubtle}>
                        {t('ui.assessment_result', { value: '42 cm' })}
                    </JempText>
                </View>
            </View>

            <ProgressHeroCard
                label={t('category.overall')}
                score={74}
                trend={12}
                chartData={HERO_HISTORY}
                emptyLabel=""
            />

            {/* Freischalt-Hinweis: Test bestanden → neue Übungen */}
            <View style={mock.unlockPill}>
                <Ionicons name="lock-open" size={14} color={GradientMid} />
                <JempText type="body-sm" color={theme.text}>{t('tutorial.assess.mock_unlocked')}</JempText>
                <JempText type="body-sm" gradient color={theme.primary}>+3</JempText>
            </View>
        </View>
    );
}

// ─── Willkommen ───────────────────────────────────────────────────────────────

// Startscreen-Video randlos hinter dem oberen Teil der Folie; läuft nur,
// solange die Willkommens-Folie sichtbar ist, und blendet nach unten aus
function WelcomeBackdrop({ active }: { active: boolean }) {
    const player = useVideoPlayer(require('@/assets/videos/start-screen.mp4'), p => {
        p.loop = true;
        p.muted = true;
    });

    useEffect(() => {
        if (active) player.play();
        else player.pause();
    }, [active, player]);

    return (
        <View style={mock.backdrop} pointerEvents="none">
            <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
            <LinearGradient
                colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.55)', theme.background]}
                locations={[0, 0.6, 1]}
                style={StyleSheet.absoluteFill}
            />
        </View>
    );
}

function WelcomeMock() {
    return (
        <View style={mock.welcomeContainer}>
            <Animated.View entering={FadeInDown.delay(200).duration(800).easing(Easing.out(Easing.cubic))} style={mock.welcomeLogo}>
                <Logo width={96} height={96} />
            </Animated.View>
        </View>
    );
}


// ─── Wo JEMP unterstützt ──────────────────────────────────────────────────────

const SUPPORT_CATEGORIES = ['strength', 'jumps', 'sprints', 'cod', 'conditioning', 'mobility'];

function SupportMock() {
    const { t } = useTranslation();
    return (
        <View style={mock.supportContainer}>
            <View style={mock.categoryGrid}>
                {SUPPORT_CATEGORIES.map((slug) => {
                    const Icon = CATEGORY_SVG_ICONS[slug];
                    return (
                        <View key={slug} style={[mock.categoryTile, { backgroundColor: theme.surface }]}>
                            <View style={mock.categoryIconWrap}>
                                {Icon && <Icon width={20} height={20} color={GradientMid} />}
                            </View>
                            <JempText type="body-sm" color={theme.text} numberOfLines={1}>
                                {getCategoryLabelShort(slug, t)}
                            </JempText>
                        </View>
                    );
                })}
            </View>
            {/* Team-Karte: Absender des Versprechens */}
            <View style={[mock.teamCard, { backgroundColor: theme.surface }]}>
                {/* Logo auf neutralem Grund, nicht auf dem Blau-Verlauf (Leonardo 14.12.) */}
                <View style={mock.teamBadge}>
                    <Logo width={22} height={22} />
                </View>
                <View style={mock.teamText}>
                    <JempText type="body-l" color={theme.text}>{t('tutorial.support.team_title')}</JempText>
                    <JempText type="body-sm" color={theme.textSubtle}>{t('tutorial.support.team_sub')}</JempText>
                </View>
                <Ionicons name="heart" size={18} color={GradientMid} />
            </View>
        </View>
    );
}

// ─── So funktioniert JEMP ─────────────────────────────────────────────────────

const HOW_EXERCISES = [
    { key: 'tutorial.how.mock_exercise_1', image: require('@/assets/stock_images/vertical_jumps.jpg'), meta: '4 × 5' },
    { key: 'tutorial.how.mock_exercise_2', image: require('@/assets/stock_images/squat_patterns.jpg'), meta: '3 × 8' },
    { key: 'tutorial.how.mock_exercise_3', image: require('@/assets/stock_images/medicine_ball.jpg'), meta: '3 × 6' },
] as const;

function HowMock() {
    const { t } = useTranslation();
    return (
        <View style={[mock.howCard, { backgroundColor: theme.surface }]}>
            <View style={mock.howHeader}>
                <JempText type="body-l" color={theme.text}>{t('tutorial.how.mock_title')}</JempText>
                <SessionChip
                    icon={<Ionicons name="library-outline" size={12} color={GradientMid} />}
                    label={t('tutorial.how.mock_library')}
                />
            </View>
            {HOW_EXERCISES.map(({ key, image, meta }, i) => {
                // Mittlere Übung zeigt den Tausch-Button aktiv
                const swapping = i === 1;
                return (
                    <View key={key} style={[mock.howRow, swapping && mock.howRowActive]}>
                        <Image source={image} style={mock.howThumb} contentFit="cover" />
                        <View style={mock.howRowText}>
                            <JempText type="body-l" color={theme.text} numberOfLines={1}>{t(key)}</JempText>
                            <View style={mock.howMetaRow}>
                                <JempText type="body-sm" color={theme.textSubtle}>{meta}</JempText>
                                <View style={mock.levelPill}>
                                    <Ionicons name="checkmark-circle" size={11} color={GradientMid} />
                                    <JempText type="caption" color={theme.textMuted} style={mock.levelPillText}>
                                        {t('tutorial.how.mock_level')}
                                    </JempText>
                                </View>
                            </View>
                        </View>
                        {swapping ? (
                            <LinearGradient
                                colors={[Cyan[500], Electric[500]]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={mock.swapBtn}
                            >
                                <Ionicons name="swap-horizontal" size={13} color="#fff" />
                                <JempText type="caption" color="#fff" style={mock.swapText}>{t('tutorial.how.mock_swap')}</JempText>
                            </LinearGradient>
                        ) : (
                            <Ionicons name="swap-horizontal" size={16} color={theme.textSubtle} />
                        )}
                    </View>
                );
            })}
        </View>
    );
}

// ─── Slides ───────────────────────────────────────────────────────────────────

type Slide = {
    id: string;
    Mock: () => React.JSX.Element;
    titleKey: string;
    bodyKey?: string;
    /** Stichpunkte statt Fließtext (So funktioniert JEMP) */
    points?: { icon: keyof typeof Ionicons.glyphMap; key: string }[];
};

const SLIDES: Slide[] = [
    { id: 'welcome', Mock: WelcomeMock, titleKey: 'tutorial.welcome.title', bodyKey: 'tutorial.welcome.body' },
    { id: 'support', Mock: SupportMock, titleKey: 'tutorial.support.title', bodyKey: 'tutorial.support.body' },
    {
        id: 'how',
        Mock: HowMock,
        titleKey: 'tutorial.how.title',
        points: [
            { icon: 'calendar-outline', key: 'tutorial.how.point_plan' },
            { icon: 'speedometer-outline', key: 'tutorial.how.point_level' },
            { icon: 'swap-horizontal', key: 'tutorial.how.point_swap' },
            { icon: 'library-outline', key: 'tutorial.how.point_library' },
        ],
    },
    { id: 'assess', Mock: AssessmentsMock, titleKey: 'tutorial.assess.title', bodyKey: 'tutorial.assess.body' },
    { id: 'ready', Mock: PlanMock, titleKey: 'tutorial.ready.title', bodyKey: 'tutorial.ready.body' },
];

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function TutorialScreen() {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const { setHasSeenTutorial } = useTutorialStore();
    const { profile } = useCurrentUser();
    const [currentIndex, setCurrentIndex] = useState(0);
    const pagerRef = useRef<ScrollView>(null);

    const isLast = currentIndex === SLIDES.length - 1;
    const firstName = profile?.first_name?.trim();

    function slideTitle(slide: Slide) {
        if (slide.id === 'welcome') {
            return firstName
                ? t('tutorial.welcome.title', { name: firstName })
                : t('tutorial.welcome.title_anon');
        }
        return t(slide.titleKey as any);
    }

    // Letzte Folie fragt „Bereit für deinen ersten Plan?“ → direkt in den Plan-Tab,
    // dort startet der User die Generierung über die Empty-State-Karte
    // Ein Event pro Folie (auch beim Wischen), ohne Doppel bei Hin und Zurück
    const seenRef = useRef(new Set<string>());
    useEffect(() => {
        const slide = SLIDES[currentIndex];
        if (!slide || seenRef.current.has(slide.id)) return;
        seenRef.current.add(slide.id);
        trackerManager.track('tutorial_slide_viewed', {
            slide: slide.id,
            slide_index: currentIndex,
            slide_count: SLIDES.length,
        });
    }, [currentIndex]);

    function finish() {
        setHasSeenTutorial(true);
        trackerManager.track('tutorial_completed', {
            slides_seen: seenRef.current.size,
            slide_count: SLIDES.length,
            destination: 'plan',
        });
        router.replace('/(tabs)/plan');
    }

    function advance() {
        if (isLast) { finish(); return; }
        // Index sofort setzen: onMomentumScrollEnd kommt erst nach der Scroll-Animation,
        // bis dahin liefen weitere Taps auf dieselbe Seite ins Leere (Rageclicks auf iOS)
        const next = currentIndex + 1;
        setCurrentIndex(next);
        pagerRef.current?.scrollTo({ x: next * width, animated: true });
    }

    return (
        <View style={styles.container}>
            <ScrollView
                ref={pagerRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                    setCurrentIndex(Math.round(e.nativeEvent.contentOffset.x / width));
                }}
            >
                {SLIDES.map((slide, i) => {
                    const { Mock, bodyKey, points } = slide;
                    return (
                        <View key={slide.id} style={[styles.page, { width, paddingTop: insets.top + 12 }]}>
                            {slide.id === 'welcome' ? <WelcomeBackdrop active={currentIndex === 0} /> : null}
                            <Animated.View
                                entering={slide.id === 'welcome' ? undefined : FadeInDown.delay(i === 0 ? 120 : 0).duration(400)}
                                style={styles.previewArea}
                            >
                                <Mock />
                            </Animated.View>
                            <View style={styles.textBlock}>
                                <JempText type="h1" color="#fff" style={styles.title}>
                                    {slideTitle(slide)}
                                </JempText>
                                {bodyKey ? (
                                    <JempText type="body-l" color={theme.textMuted} style={styles.body}>
                                        {t(bodyKey as any)}
                                    </JempText>
                                ) : null}
                                {points ? (
                                    <View style={styles.points}>
                                        {points.map(({ icon, key }) => (
                                            <View key={key} style={styles.pointRow}>
                                                <Ionicons name={icon} size={18} color={GradientMid} style={styles.pointIcon} />
                                                <JempText type="body-l" color={theme.textMuted} style={styles.pointText}>
                                                    {t(key as any)}
                                                </JempText>
                                            </View>
                                        ))}
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    );
                })}
            </ScrollView>

            {/* Footer: Dots + CTA, für alle Slides fix */}
            <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
                <View style={styles.dots}>
                    {SLIDES.map((_, i) => (
                        <Animated.View
                            key={i}
                            layout={LinearTransition.duration(200)}
                            style={[styles.dot, i === currentIndex && styles.dotActive]}
                        />
                    ))}
                </View>
                <Pressable style={styles.button} onPress={advance}>
                    <LinearGradient
                        colors={[Cyan[500], Electric[500]]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.buttonGradient}
                    >
                        <JempText type="button" color="#fff">
                            {isLast ? t('tutorial.cta_ready') : t('tutorial.cta_continue')}
                        </JempText>
                    </LinearGradient>
                </Pressable>
            </View>
        </View>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.background,
    },
    page: {
        flex: 1,
        paddingHorizontal: 24,
    },
    previewArea: {
        flex: 1,
        justifyContent: 'center',
    },
    textBlock: {
        gap: 10,
        paddingBottom: 8,
    },
    title: {
        letterSpacing: -0.5,
    },
    body: {
        lineHeight: 24,
    },
    points: {
        gap: 10,
    },
    pointRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    pointIcon: {
        marginTop: 3,
    },
    pointText: {
        flex: 1,
        lineHeight: 24,
    },
    footer: {
        paddingHorizontal: 24,
        paddingTop: 16,
        gap: 18,
    },
    dots: {
        flexDirection: 'row',
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.2)',
    },
    dotActive: {
        width: 18,
        backgroundColor: GradientMid,
    },
    button: {
        borderRadius: 100,
        overflow: 'hidden',
    },
    buttonGradient: {
        height: 52,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

// ─── Mock Styles ──────────────────────────────────────────────────────────────

const mock = StyleSheet.create({
    // Plan
    planContainer: {
        gap: 12,
    },
    weekInfoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 2,
    },
    weekStrip: {
        flexDirection: 'row',
        gap: 4,
    },
    dayTile: {
        flex: 1,
        borderRadius: 10,
        paddingVertical: 7,
        alignItems: 'center',
        gap: 2,
        overflow: 'hidden',
    },
    dayName: { fontSize: 9, lineHeight: 12, letterSpacing: 0.5 },
    dayNumber: { fontSize: 15, lineHeight: 18 },
    todayLabel: { fontSize: 7, lineHeight: 10, letterSpacing: 0.5 },
    dotSlot: { height: 10, alignItems: 'center', justifyContent: 'center' },
    sessionDot: { width: 5, height: 5, borderRadius: 3 },
    cardGlow: {
        borderRadius: 20,
        shadowColor: GradientMid,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.45,
        shadowRadius: 16,
        elevation: 8,
    },
    sessionCard: {
        borderRadius: 20,
        overflow: 'hidden',
        height: 240,
    },
    cardContent: {
        position: 'absolute',
        bottom: 18,
        left: 18,
        right: 18,
        gap: 8,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },

    // Assessments
    assessContainer: {
        gap: 12,
    },
    assessCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    circleFilled: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    assessText: {
        flex: 1,
        gap: 1,
    },

    unlockPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: 8,
        borderRadius: 100,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        backgroundColor: theme.surface,
    },

    // Willkommen
    backdrop: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '68%',
    },
    welcomeContainer: {
        height: 260,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Frei auf dem Video, nur ein dunkler Schatten für Kontrast
    welcomeLogo: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.5,
        shadowRadius: 16,
    },

    // Unterstützung
    supportContainer: {
        gap: 12,
    },
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    categoryTile: {
        width: '31.5%',
        flexGrow: 1,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
        gap: 8,
    },
    categoryIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    teamCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    teamBadge: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.background,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    teamText: {
        flex: 1,
        gap: 1,
    },

    // So funktioniert JEMP
    howCard: {
        borderRadius: 20,
        padding: 14,
        gap: 8,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    howHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 2,
        paddingBottom: 2,
    },
    howRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderRadius: 14,
        padding: 8,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    howRowActive: {
        borderColor: GradientMid,
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    howThumb: {
        width: 44,
        height: 44,
        borderRadius: 10,
    },
    howRowText: {
        flex: 1,
        gap: 2,
    },
    howMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    levelPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    levelPillText: { fontSize: 11, lineHeight: 14 },
    swapBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderRadius: 100,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    swapText: { fontSize: 11, lineHeight: 14 },
});
