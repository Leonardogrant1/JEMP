import { SpotlightGuide } from '@/components/guide/spotlight-guide';
import { FlexibleWeekList } from '@/components/plan/FlexibleWeekList';
import { DayVariant, RestDayCard } from '@/components/rest-day-card';
import { useTabBarInset } from '@/components/tab-bar';
import { PlanCompletedHomeCard } from '@/components/today-session/PlanCompletedHomeCard';
import { PlanGenerating } from '@/components/today-session/PlanGenerating';
import { TodayScreenHeader } from '@/components/today-session/TodayScreenHeader';
import { TodaysSessionCta, TodaysSessionHero } from '@/components/today-session/TodaysSessionCard';
import { SessionPager } from '@/components/plan/SessionPager';
import { Colors } from '@/constants/theme';
import { toDateStr } from '@/helpers/date-helpers';
import { getDayVariant, getNextScheduledSession, getTodaySessions } from '@/helpers/session-helpers';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useGuide } from '@/hooks/use-guide';
import { useCompletedSessionCountQuery } from '@/queries/use-completed-session-count-query';
import { useFocusEffect } from 'expo-router';
import { useCurrentUser } from '@/providers/current-user-provider';
import { usePlan } from '@/providers/plan-provider';
import { usePlanGenerationStore } from '@/stores/plan-generation-store';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';



export default function HomeScreen() {
    const { t } = useTranslation();
    const { profile } = useCurrentUser();
    const { plan, calendarSessions } = usePlan();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    // calendarSessions: unplatzierte flexible Sessions (Mobility/Sprint) gehören
    // nicht in Hero/»nächste Session« — sie stehen in der FlexibleWeekList.
    const todaySessions = useMemo(() => getTodaySessions(calendarSessions), [calendarSessions]);
    const nextScheduledSession = useMemo(
        () => (todaySessions.length > 0 ? null : getNextScheduledSession(calendarSessions)),
        [todaySessions, calendarSessions],
    );

    const todayVariant = useMemo((): DayVariant => {
        return getDayVariant(new Date(), profile?.weekly_schedule, profile?.sport?.slug);
    }, [profile]);

    const { isGenerating } = usePlanGenerationStore();
    const tabBarInset = useTabBarInset();

    // Same condition as the plan tab: past the end date no sessions exist,
    // so point to the plan tab's completion state instead of a rest day
    const planExpired = !!plan?.end_date && plan.end_date < toDateStr(new Date());

    // Erst-Erklärungen: Einheiten (nur bis zur ersten absolvierten) und Wochen-Checkliste
    // (eigene, weil sie erst mit einem späteren Plan auftauchen kann). Sind beide neu,
    // kommt die Checkliste nach der Einheiten-Erklärung.
    const [isFocused, setIsFocused] = useState(false);
    useFocusEffect(useCallback(() => {
        setIsFocused(true);
        return () => setIsFocused(false);
    }, []));
    const { data: completedSessions } = useCompletedSessionCountQuery();
    const sessionsRef = useRef<View>(null);
    const checklistRef = useRef<View>(null);
    // FlexibleWeekList rendert nichts ohne offene Einheiten — sichtbar = Höhe > 0
    const [checklistVisible, setChecklistVisible] = useState(false);
    const sessionsGuide = useGuide('today_sessions', {
        ready: !isGenerating && !planExpired && todaySessions.length > 0,
        focused: isFocused,
        audience: completedSessions == null ? null : completedSessions === 0,
    });
    const checklistGuide = useGuide('today_checklist', {
        ready: !isGenerating && !planExpired && checklistVisible,
        focused: isFocused && !sessionsGuide.eligible,
        audience: true,
    });


    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top']}>
            {isGenerating ? <PlanGenerating /> :
                <View style={[styles.content, { paddingBottom: tabBarInset }]}>

                    {/* ── Header ── */}
                    <TodayScreenHeader />

                    {planExpired ? (
                        <PlanCompletedHomeCard />
                    ) : todaySessions.length > 0 ? (
                        <View ref={sessionsRef} collapsable={false} style={styles.pagerWrap}>
                            <SessionPager
                                sessions={todaySessions}
                                theme={theme}
                                showCounter
                                renderCard={(s) => <TodaysSessionHero session={s} />}
                                renderActions={(s) => <TodaysSessionCta session={s} />}
                            />
                        </View>
                    ) : (
                        <RestDayCard
                            variant={todayVariant}
                            sport={profile?.sport}
                            nextSessionDate={nextScheduledSession ? new Date(nextScheduledSession.scheduled_at!) : undefined}
                        />
                    )}

                    {/* Flexible Wochen-Sessions (Sprint/Mobility) als To-do-Checkliste */}
                    {!planExpired && (
                        <View
                            ref={checklistRef}
                            collapsable={false}
                            onLayout={(e) => setChecklistVisible(e.nativeEvent.layout.height > 0)}
                        >
                            <FlexibleWeekList theme={theme} />
                        </View>
                    )}

                </View>}

            {sessionsGuide.visible ? (
                <SpotlightGuide
                    guide="today_sessions"
                    steps={[
                        { id: 'session', text: t('guide.today_session'), target: sessionsRef },
                        { id: 'multiple', text: t('guide.today_multiple'), target: sessionsRef },
                    ]}
                    onDone={() => sessionsGuide.done()}
                />
            ) : checklistGuide.visible ? (
                <SpotlightGuide
                    guide="today_checklist"
                    steps={[{ id: 'checklist', text: t('guide.today_checklist'), target: checklistRef }]}
                    onDone={() => checklistGuide.done()}
                />
            ) : null}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    pagerWrap: { flex: 1 },
    content: {
        flex: 1,
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 16,
        gap: 20,
    },
});
