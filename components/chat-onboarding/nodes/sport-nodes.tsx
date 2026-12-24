// Antwort-Widgets Kapitel 1 · Dein Sport
import { ChoiceCards } from '@/components/chat-onboarding/widgets/choice-cards';
import { CompetitionDatePicker } from '@/components/chat-onboarding/widgets/competition-date-picker';
import { DataGate } from '@/components/chat-onboarding/widgets/data-gate';
import { DayPicker, type SportDayMark } from '@/components/chat-onboarding/widgets/day-picker';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { TextAnswer } from '@/components/chat-onboarding/widgets/text-answer';
import { JempText } from '@/components/jemp-text';
import { intensityColor } from '@/components/plan-generation/WeekLoadSummary';
import { SegmentScale } from '@/components/ui/segment-scale';
import {
    ATHLETIC_GROUPS, fallbackSportSlug, phaseQuestionFor, type AthleticGroup,
} from '@/constants/athletic-groups';
import { Colors, Fonts } from '@/constants/theme';
import { INTENSITY_MAX } from '@/lib/chat-onboarding/schedule';
import {
    gameDaysOf, isSeasonalSport, trainingDaysOf, writeGameDays, writePhase, writeSport,
    writeSportDays, writeSportIntensities, writeSportUnmatched, type SeasonPhase,
} from '@/lib/chat-onboarding/writes';
import { onboardingEvents } from '@/lib/onboarding-events';
import { requestSportMapping, resolveSportMapping, sportRowForResolution } from '@/lib/sport-mapping';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { AskCtx, ChatVariant, SportRow } from '../flow-types';
import { phaseProps, sportIntensityProps, sportWeekProps } from '@/lib/chat-onboarding/tracking';
import { dayList, dayShort, groupTitle, loadReaction, sessionTypeLabel, trackChat } from './shared';

type Props = { ctx: AskCtx };

export const SPORT_CHIPS = ['soccer', 'boxing', 'basketball', 'mma', 'tennis', 'muay_thai', 'bjj', 'handball'] as const;
const GENERAL_CHIP = 'general';

type InputKind = 'chip' | 'text' | 'group_pick' | 'general';
type Matched = 'sport' | 'group' | 'none';

// Sport-Zuordnung tracken — ohne Freitext (PII-frei)
function trackSportMapped(variant: ChatVariant, inputKind: InputKind, matched: Matched, sport: string | null, group: AthleticGroup | null) {
    trackChat(variant, 'onboarding_sport_mapped', {
        input_kind: inputKind,
        matched,
        sport,
        athletic_group: group,
        $set: { athletic_group: group },
    });
}

function findSport(sports: SportRow[] | null, slug: string): SportRow | null {
    return sports?.find((s) => s.slug === slug) ?? null;
}

// ── sport ────────────────────────────────────────────────────────────────

export function SportAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    const sports = rt.data.sports;

    // Läuft immer innerhalb von ctx.commit (Antwort schon beansprucht)
    function applySport(row: SportRow, group: AthleticGroup, freeText: string | null, kind: InputKind, matched: Matched, userText: string | null) {
        ctx.set((s) => writeSport(s, { sportId: row.id, slug: row.slug, group, freeText }));
        ctx.setLocal({ sportResolution: 'resolved', unmatchedText: null });
        trackSportMapped(ctx.variant, kind, matched, row.slug, group);
        onboardingEvents.sportSelected(ctx.variant);
        ctx.answer(userText);
    }

    function onSuggestion(id: string) {
        if (id === GENERAL_CHIP) {
            const row = findSport(sports, fallbackSportSlug('general'));
            if (row) ctx.commit(() => applySport(row, 'general', null, 'general', 'group', t('chat_onboarding.sport_general')));
            return;
        }
        const row = findSport(sports, id);
        if (row) ctx.commit(() => applySport(row, row.athletic_group ?? 'general', null, 'chip', 'sport', t(`sport.${id}`)));
    }

    // Antwort sofort beanspruchen: ein zweites Absenden (oder ein Chip-Tipp)
    // während der KI-Zuordnung läuft ins Leere
    function onSubmit(text: string) {
        ctx.commit(() => resolveFreeText(text));
    }

    async function resolveFreeText(text: string) {
        await ctx.say([], { user: text });
        ctx.setBusy(true);
        const res = resolveSportMapping(await requestSportMapping(text));
        ctx.setBusy(false);
        if (res.kind === 'sport') {
            const hit = sportRowForResolution(sports, res);
            if (hit) {
                applySport(hit.row, hit.group, text, 'text', hit.matched, null);
                return;
            }
        }
        // Keine Zuordnung (oder API weg) → Gruppen-Auswahl, blockiert nie
        ctx.set((s) => writeSportUnmatched(s, { freeText: text }));
        ctx.setLocal({ sportResolution: 'pick_group', unmatchedText: text });
        ctx.answer(null);
    }

    const suggestions = [
        ...SPORT_CHIPS.map((slug) => ({ id: slug, label: t(`sport.${slug}`) })),
        { id: GENERAL_CHIP, label: t('chat_onboarding.sport_general') },
    ];

    return (
        <DataGate ready={!!sports} error={rt.data.baseError} onRetry={rt.data.reload}>
            <TextAnswer
                placeholder={t('chat_onboarding.sport_placeholder')}
                suggestions={suggestions}
                onSubmit={onSubmit}
                onSuggestion={onSuggestion}
            />
        </DataGate>
    );
}

// ── sport_group_pick ─────────────────────────────────────────────────────

export function GroupPickAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    const options = ATHLETIC_GROUPS.map((g) => ({
        id: g,
        title: groupTitle(t, g),
        subtitle: t(`chat_onboarding.group_${g}_examples`),
    }));

    function onSelect(id: string) {
        const g = id as AthleticGroup;
        const row = findSport(rt.data.sports, fallbackSportSlug(g));
        if (!row) return;
        ctx.commit(() => {
            // sportResolution bleibt 'pick_group' — Zurück landet wieder hier
            ctx.set((s) => writeSport(s, { sportId: row.id, slug: row.slug, group: g, freeText: rt.local.unmatchedText }));
            trackSportMapped(ctx.variant, 'group_pick', 'none', row.slug, g);
            onboardingEvents.sportSelected(ctx.variant);
            ctx.answer(groupTitle(t, g));
        });
    }

    return (
        <DataGate ready={!!rt.data.sports} error={rt.data.baseError} onRetry={rt.data.reload}>
            <ChoiceCards options={options} value={ctx.state.athletic_group ?? undefined} onSelect={onSelect} />
        </DataGate>
    );
}

// ── sport_confirm ────────────────────────────────────────────────────────

export function SportConfirmAnswer({ ctx }: Props) {
    const { t } = ctx;
    return (
        <ChoiceCards
            options={[
                { id: 'yes', title: t('chat_onboarding.confirm_yes') },
                { id: 'other', title: t('chat_onboarding.confirm_other') },
            ]}
            onSelect={(id) => {
                if (id === 'other') ctx.jumpTo('sport');
                else ctx.commit(() => ctx.answer(t('chat_onboarding.confirm_yes')));
            }}
        />
    );
}

// ── phase ────────────────────────────────────────────────────────────────

const SEASON_PHASES: SeasonPhase[] = ['off_season', 'pre_season', 'in_season'];

function trackPhase(variant: ChatVariant, kind: 'season' | 'competition') {
    trackChat(variant, 'onboarding_season_phase_selected', phaseProps(useOnboardingStore.getState(), kind));
}

export function PhaseAnswer({ ctx }: Props) {
    const { t } = ctx;
    // Datumsformat in der App-Sprache (nicht Geräte-Locale)
    const { i18n } = useTranslation();
    const kind = phaseQuestionFor(ctx.state);
    const [stage, setStage] = useState<'ask' | 'date'>('ask');

    if (kind === 'season') {
        return (
            <ChoiceCards
                options={SEASON_PHASES.map((p) => ({
                    id: p,
                    title: t(`chat_onboarding.phase_${p}`),
                    subtitle: t(`chat_onboarding.phase_${p}_sub`),
                }))}
                value={ctx.state.season_phase ?? undefined}
                onSelect={(id) => {
                    const phase = id as SeasonPhase;
                    ctx.commit(() => {
                        ctx.set((s) => writePhase(s, { kind: 'season', phase }));
                        trackPhase(ctx.variant, 'season');
                        ctx.answer(t(`chat_onboarding.phase_${phase}`));
                    });
                }}
            />
        );
    }

    if (stage === 'date') {
        return (
            <CompetitionDatePicker
                onConfirm={(iso) => ctx.commit(() => {
                    ctx.set((s) => writePhase(s, { kind: 'competition', date: iso }));
                    trackPhase(ctx.variant, 'competition');
                    const label = new Date(`${iso}T00:00:00`).toLocaleDateString(i18n.language, {
                        day: 'numeric', month: 'long', year: 'numeric',
                    });
                    ctx.answer(label, [t('chat_onboarding.phase_date_reaction', { date: label })]);
                })}
            />
        );
    }

    return (
        <ChoiceCards
            options={[
                { id: 'yes', title: t('chat_onboarding.yes') },
                { id: 'no', title: t('chat_onboarding.no') },
            ]}
            value={ctx.state.competition_date ? 'yes' : undefined}
            onSelect={(id) => {
                if (id === 'no') {
                    ctx.commit(() => {
                        ctx.set((s) => writePhase(s, { kind: 'competition', date: null }));
                        trackPhase(ctx.variant, 'competition');
                        ctx.answer(t('chat_onboarding.no'));
                    });
                    return;
                }
                setStage('date');
                ctx.say([t('chat_onboarding.phase_date_question')], { user: t('chat_onboarding.yes') });
            }}
        />
    );
}

// ── game_days (nur Saison-Sport in der Saison) ───────────────────────────

export function GameDaysAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [days, setDays] = useState<number[]>(() => gameDaysOf(ctx.state));

    function confirm(selected: number[]) {
        ctx.commit(() => {
            ctx.set((s) => writeGameDays(s, { days: selected }));
            trackChat(ctx.variant, 'onboarding_game_days_selected', sportWeekProps(useOnboardingStore.getState()));
            // Die Trainingsfrage folgt immer — Belastungs-Reaktion kommt danach
            ctx.answer(selected.length > 0 ? dayList(t, selected) : t('chat_onboarding.game_days_none'));
        });
    }

    return (
        <DayPicker
            value={days}
            onChange={setDays}
            onConfirm={() => confirm(days)}
            extraOption={{ label: t('chat_onboarding.game_days_none'), onPress: () => confirm([]) }}
        />
    );
}

// ── sport_days (Trainingstage) ───────────────────────────────────────────

function noTrainingLabel(t: AskCtx['t'], s: AskCtx['state']): string {
    if (s.athletic_group === 'general') return t('chat_onboarding.days_none_general');
    return t(isSeasonalSport(s) ? 'chat_onboarding.days_none_training' : 'chat_onboarding.days_none');
}

export function SportDaysAnswer({ ctx }: Props) {
    const { t } = ctx;
    // Spieltage stehen schon fest: orange markiert und nicht zusätzlich als Training wählbar
    const games = gameDaysOf(ctx.state);
    const marks: Partial<Record<number, SportDayMark>> = Object.fromEntries(games.map((d) => [
        d, { tone: 'competition' as const, label: sessionTypeLabel(t, ctx.state.sport_slug, 'game') },
    ]));
    const [days, setDays] = useState<number[]>(() => trainingDaysOf(ctx.state));

    function confirm(selected: number[]) {
        ctx.commit(() => {
            ctx.set((s) => writeSportDays(s, { days: selected }));
            const s = useOnboardingStore.getState();
            trackChat(ctx.variant, 'onboarding_sport_days_selected', sportWeekProps(s));
            if (selected.length > 0) {
                // sport_intensity folgt und bringt die Belastungs-Reaktion
                ctx.answer(dayList(t, selected));
                return;
            }
            ctx.answer(
                noTrainingLabel(t, s),
                [s.weekly_schedule.sessions.length > 0
                    ? loadReaction(t, s.weekly_schedule, s.sport_slug)
                    : t('chat_onboarding.days_none_reaction')],
            );
        });
    }

    return (
        <DayPicker
            value={days.filter((d) => !games.includes(d))}
            onChange={setDays}
            marks={marks}
            locked={games}
            lockedInfo={(day) => ({
                title: t('chat_onboarding.locked_day_title', { day }),
                message: t('chat_onboarding.locked_day_sport'),
            })}
            onConfirm={() => confirm(days.filter((d) => !games.includes(d)))}
            extraOption={{ label: noTrainingLabel(t, ctx.state), onPress: () => confirm([]) }}
        />
    );
}

// ── sport_intensity (Intensität je Trainingstag, Skala wie sport-day-editor) ──

/** Intensität wird nur für Trainings gefragt — Spiele/Wettkämpfe hat der sport-day-editor ohne Regler. */
export function asksSportIntensity(s: Parameters<typeof trainingDaysOf>[0]): boolean {
    return trainingDaysOf(s).length > 0;
}

export function SportIntensityAnswer({ ctx }: Props) {
    const { t } = ctx;
    const { height } = useWindowDimensions();
    const sessions = ctx.state.weekly_schedule?.sessions ?? [];
    const [values, setValues] = useState<Record<number, number>>(() => Object.fromEntries(
        sessions.filter((x) => x.type === 'team_training').map((x) => [x.day_of_week, x.intensity]),
    ));
    // Horizontal-Drag am Regler sperrt das Scrollen der Liste (wie SegmentScale vorsieht)
    const [dragging, setDragging] = useState(false);

    function confirm() {
        ctx.commit(() => {
            ctx.set((s) => writeSportIntensities(s, { intensities: values }));
            const s = useOnboardingStore.getState();
            trackChat(ctx.variant, 'onboarding_sport_intensity_set', sportIntensityProps(s));
            const summary = trainingDaysOf(s)
                .map((d) => `${dayShort(t, d)} ${values[d]}/${INTENSITY_MAX}`)
                .join(', ');
            ctx.answer(summary, [loadReaction(t, s.weekly_schedule, s.sport_slug)]);
        });
    }

    return (
        <View style={styles.stack}>
            <ScrollView
                style={{ maxHeight: height * 0.42 }}
                scrollEnabled={!dragging}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
            >
                <View style={styles.rows}>
                    {sessions.map((x) => {
                        const title = `${dayShort(t, x.day_of_week)} · ${sessionTypeLabel(t, ctx.state.sport_slug, x.type)}`;
                        const value = values[x.day_of_week];
                        if (x.type !== 'team_training' || value === undefined) {
                            // Spiel/Wettkampf: nur zur Orientierung, ohne Regler (wie im sport-day-editor)
                            return (
                                <View key={x.day_of_week} style={[styles.row, styles.rowMuted]}>
                                    <JempText type="body-sm" color={Colors.dark.textMuted} style={styles.rowTitle}>{title}</JempText>
                                </View>
                            );
                        }
                        return (
                            <View key={x.day_of_week} style={styles.row}>
                                <View style={styles.rowHead}>
                                    <JempText type="body-sm" color={Colors.dark.text} style={styles.rowTitle}>{title}</JempText>
                                    <JempText type="body-sm" color={intensityColor(value)} style={styles.rowValue}>{value}</JempText>
                                </View>
                                <SegmentScale
                                    value={value}
                                    max={INTENSITY_MAX}
                                    color={intensityColor(value)}
                                    trackColor={Colors.dark.borderStrong}
                                    onSelect={(v) => setValues((cur) => ({ ...cur, [x.day_of_week]: v }))}
                                    onEngagedChange={setDragging}
                                />
                            </View>
                        );
                    })}
                </View>
            </ScrollView>
            <GradientButton label={t('chat_onboarding.continue')} onPress={confirm} />
        </View>
    );
}

const styles = StyleSheet.create({
    stack: { gap: 10 },
    rows: { gap: 8 },
    row: {
        paddingTop: 12,
        paddingBottom: 4,
        paddingHorizontal: 14,
        borderRadius: 16,
        backgroundColor: Colors.dark.cardElevated,
    },
    rowMuted: { paddingBottom: 12 },
    rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    rowTitle: { fontFamily: Fonts.satoshiMedium },
    rowValue: { fontFamily: Fonts.satoshiBold, fontVariant: ['tabular-nums'] },
});
