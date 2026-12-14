// Antwort-Widgets Kapitel 2 · Dein Training
import { JempText } from '@/components/jemp-text';
import { ChoiceCards } from '@/components/chat-onboarding/widgets/choice-cards';
import { DataGate } from '@/components/chat-onboarding/widgets/data-gate';
import { DayPicker, MARK_COLORS, type SportDayMark } from '@/components/chat-onboarding/widgets/day-picker';
import { EquipmentGrid } from '@/components/chat-onboarding/widgets/equipment-grid';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { MultiChips } from '@/components/chat-onboarding/widgets/multi-chips';
import { PillarStepperList, type PillarListItem } from '@/components/pillars/pillar-stepper-list';
import { getCategoryLabel } from '@/constants/category-labels';
import { ENV_ICONS } from '@/constants/environment-icons';
import { Colors, Cyan, Fonts } from '@/constants/theme';
import { getSportKind } from '@/constants/sports';
import { pillarSummary } from '@/lib/chat-onboarding/answer-labels';
import { validateWorkoutDays } from '@/lib/chat-onboarding/schedule';
import type { Experience } from '@/lib/chat-onboarding/scores';
import {
    envEquipmentPrefill, levelAnswersOf, weekPlanDefaults, writeEnvEquipment, writeEnvironments,
    writeExperience, writeLevel, writePillars, writePillarsEdit, writeSprintClub,
    writeSprintDistance, writeWeekPlan, writeWorkoutDays, type DurationMinutes, type SprintDistance,
    type WeekPlanDay,
} from '@/lib/chat-onboarding/writes';
import { useEnvironmentEquipment } from '@/hooks/use-equipment-selection';
import { onboardingEvents } from '@/lib/onboarding-events';
import {
    initialLevels, normalizeToBudget, pillarBudget, visiblePillars, type PillarLevel, type PillarPreset,
} from '@/lib/pillar-budget';
import { supabase } from '@/services/supabase/client';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { visibleCategorySlugs, type AskCtx, type ChatRuntime } from '../flow-types';
import { equipmentProps, weekPlanProps, workoutDaysProps, workoutDaysRejectedProps } from '@/lib/chat-onboarding/tracking';
import { dayList, dayShort, sessionTypeLabel, trackChat } from './shared';

type Props = { ctx: AskCtx };

/** Feste Reihenfolge der Selbsteinschätzung (Spec §7.2). */
export const LEVEL_ORDER = [
    'strength', 'lower_body_plyometrics', 'sprints', 'cod',
    'upper_body_plyometrics', 'conditioning', 'mobility',
] as const;
export type LevelSlug = (typeof LEVEL_ORDER)[number];

const ANCHOR_COUNT = 5;

function categoryRefs(rt: ChatRuntime) {
    return (rt.data.categories ?? []).map((c) => ({ id: c.id, slug: c.slug }));
}

function hasVisibleLevelAfter(rt: ChatRuntime, slug: LevelSlug | null): boolean {
    const visible = visibleCategorySlugs(rt.data);
    const from = slug ? LEVEL_ORDER.indexOf(slug) + 1 : 0;
    return LEVEL_ORDER.slice(from).some((s) => visible.has(s));
}

// ── experience ───────────────────────────────────────────────────────────

const EXPERIENCES: Experience[] = ['beginner', 'intermediate', 'experienced'];

export function ExperienceAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    // Kategorien + Relevanz müssen da sein: die Level-Knoten danach hängen daran
    const ready = !!rt.data.categories && rt.data.presets !== null;

    function onSelect(id: string) {
        const experience = id as Experience;
        ctx.commit(() => {
            ctx.set((s) => writeExperience(s, { experience, categories: categoryRefs(rt) }));
            trackChat(ctx.variant, 'onboarding_experience_selected', {
                experience,
                $set: { training_experience: experience },
            });
            const asksLevels = hasVisibleLevelAfter(rt, null);
            // Keine Kategorie zu fragen → Scores stehen schon, Event jetzt
            if (!asksLevels) onboardingEvents.categoryLevelsSelected(ctx.variant);
            ctx.answer(t(`chat_onboarding.experience_${experience}`), asksLevels ? [t('chat_onboarding.experience_reaction')] : []);
        });
    }

    return (
        <DataGate ready={ready} error={rt.data.baseError} onRetry={rt.data.reload}>
            <ChoiceCards
                options={EXPERIENCES.map((e) => ({
                    id: e,
                    title: t(`chat_onboarding.experience_${e}`),
                    subtitle: t(`chat_onboarding.experience_${e}_sub`),
                }))}
                value={ctx.state.training_experience ?? undefined}
                onSelect={onSelect}
            />
        </DataGate>
    );
}

// ── level_<slug> ─────────────────────────────────────────────────────────

export function levelAnchor(t: TFunction, slug: LevelSlug, i: number): string {
    return t(`chat_onboarding.level_${slug}_${i}`);
}

export function LevelAnswer({ ctx, slug }: Props & { slug: LevelSlug }) {
    const { t, rt } = ctx;
    const prev = levelAnswersOf(ctx.state.categoryLevels)[slug];

    function commit(answer: number | 'unknown', label: string) {
        ctx.commit(() => {
            ctx.set((s) => writeLevel(s, { slug, answer, categories: categoryRefs(rt) }));
            // Letzte gefragte Kategorie → ein Event pro Kategorie wie im klassischen Step
            if (!hasVisibleLevelAfter(rt, slug)) onboardingEvents.categoryLevelsSelected(ctx.variant);
            ctx.answer(label);
        });
    }

    return (
        <ChoiceCards
            options={Array.from({ length: ANCHOR_COUNT }, (_, i) => ({ id: String(i), title: levelAnchor(t, slug, i) }))}
            value={typeof prev === 'number' ? String(prev) : undefined}
            onSelect={(id) => commit(Number(id), levelAnchor(t, slug, Number(id)))}
            secondary={{
                label: t('chat_onboarding.level_unknown'),
                onPress: () => commit('unknown', t('chat_onboarding.level_unknown')),
            }}
        />
    );
}

// ── pillars ──────────────────────────────────────────────────────────────

/** Prefill wie pillar-stepper-step: Store (Zurück) > DB-Zeilen > Preset, ins Budget normalisiert. */
async function loadPillarLevels(rt: ChatRuntime, stored: PillarLevel[]): Promise<PillarLevel[]> {
    const visible = visiblePillars((rt.data.presets ?? []).map((p) => ({ categoryId: p.categoryId, slug: p.slug, level: p.level })));
    let prefill: PillarLevel[] | null = stored.length > 0 ? stored : null;
    if (!prefill) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
            const { data: dbRows } = await supabase
                .from('user_pillar_levels')
                .select('level, categories(id, slug)')
                .eq('user_id', session.user.id);
            if (dbRows && dbRows.length > 0) {
                prefill = dbRows.map((r: any) => ({ categoryId: r.categories.id, slug: r.categories.slug, level: r.level }));
            }
        }
    }
    return normalizeToBudget(initialLevels(visible, prefill), pillarBudget(visible.length));
}

function Dots({ level }: { level: number }) {
    return (
        <View style={styles.dots}>
            {[1, 2, 3].map((i) => (
                <View key={i} style={[styles.dot, i <= level && styles.dotOn]} />
            ))}
        </View>
    );
}

export function PillarsAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    const [levels, setLevels] = useState<PillarLevel[] | null>(null);
    const [error, setError] = useState(false);
    const presets = rt.data.presets;

    useEffect(() => {
        if (!presets || presets.length === 0) return;
        let cancelled = false;
        loadPillarLevels(rt, ctx.state.pillarLevels)
            .then((initial) => {
                if (cancelled) return;
                setLevels(initial);
                // Wie der klassische Step: geladene Stufen sofort in den Store
                ctx.set({ pillarLevels: initial });
            })
            .catch(() => { if (!cancelled) setError(true); });
        return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presets]);

    const ready = !!levels && levels.length > 0;

    function onSelect(id: string) {
        if (!levels || levels.length === 0) return;
        const customize = id === 'edit';
        ctx.commit(() => {
            ctx.setLocal({ customizePillars: customize });
            trackChat(ctx.variant, 'onboarding_pillars_choice', { customize });
            ctx.set((s) => writePillars(s, { levels }));
            ctx.answer(t(customize ? 'chat_onboarding.pillars_edit' : 'chat_onboarding.pillars_ok'));
        });
    }

    return (
        <DataGate
            ready={ready}
            error={error || rt.data.presetsError}
            onRetry={() => { setError(false); rt.data.reload(); }}
        >
            <View style={styles.stack}>
                <View style={styles.summary}>
                    {(levels ?? []).map((l) => {
                        const preset = presets?.find((p) => p.slug === l.slug);
                        return (
                            <View key={l.slug} style={styles.summaryRow}>
                                <JempText type="body-sm" color={Colors.dark.text}>
                                    {getCategoryLabel(l.slug, t, preset?.name_i18n)}
                                </JempText>
                                <Dots level={l.level} />
                            </View>
                        );
                    })}
                </View>
                <ChoiceCards
                    options={[
                        { id: 'ok', title: t('chat_onboarding.pillars_ok') },
                        { id: 'edit', title: t('chat_onboarding.pillars_edit') },
                    ]}
                    onSelect={onSelect}
                />
            </View>
        </DataGate>
    );
}

// ── pillars_edit (Stepper inline im Dock, Budget-Logik wie pillar-stepper-step) ──

type PillarItem = PillarPreset & PillarListItem;

export function PillarsEditAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    const presets = rt.data.presets;
    const pillars = useMemo(() => visiblePillars((presets ?? []).map((p) => ({
        categoryId: p.categoryId,
        slug: p.slug,
        level: p.level,
        label: getCategoryLabel(p.slug, t, p.name_i18n),
        description_i18n: p.description_i18n,
    }))) as PillarItem[], [presets, t]);
    const budget = pillarBudget(pillars.length);
    // Prefill: Stufen aus dem Schwerpunkt-Knoten (Store), sonst Preset — ins Budget normalisiert
    const seed = () => {
        const stored = ctx.state.pillarLevels;
        return normalizeToBudget(initialLevels(pillars, stored.length > 0 ? stored : null), budget);
    };
    const [levels, setLevels] = useState<PillarLevel[]>(seed);
    // Presets laden nach (Retry/Reload) → neu ableiten, sonst hinge das Dock auf []
    // (Anpassen während des Renderns statt Effect, siehe react.dev „You might not need an effect“)
    const [seededFrom, setSeededFrom] = useState(presets);
    if (seededFrom !== presets) {
        setSeededFrom(presets);
        setLevels(seed());
    }
    const labelOf = (slug: string) => pillars.find((p) => p.slug === slug)?.label ?? getCategoryLabel(slug, t);

    function confirm() {
        if (levels.length === 0) return;
        ctx.commit(() => {
            ctx.set((s) => writePillarsEdit(s, { levels, budget }));
            ctx.answer(pillarSummary(levels, labelOf));
        });
    }

    return (
        <DataGate ready={levels.length > 0} error={rt.data.presetsError} onRetry={rt.data.reload}>
            <View style={styles.stack}>
                <PillarStepperList pillars={pillars} levels={levels} budget={budget} onChange={setLevels} />
                <GradientButton label={t('chat_onboarding.pillars_edit_done')} onPress={confirm} />
            </View>
        </DataGate>
    );
}

// ── sprint_club / sprint_distance (Werte wie SprintContextForm) ─────────

export function SprintClubAnswer({ ctx }: Props) {
    const { t } = ctx;
    const value = ctx.state.sprintClubAnswered ? String(!!ctx.state.sprints_covered_by_club) : undefined;
    return (
        <ChoiceCards
            options={[
                { id: 'true', title: t('sprint_context.club_yes') },
                { id: 'false', title: t('sprint_context.club_no') },
            ]}
            value={value}
            onSelect={(id) => {
                const covered = id === 'true';
                ctx.commit(() => {
                    ctx.set((s) => writeSprintClub(s, { covered }));
                    ctx.answer(t(covered ? 'sprint_context.club_yes' : 'sprint_context.club_no'));
                });
            }}
        />
    );
}

const DISTANCES: SprintDistance[] = ['under_20m', '20_40m', 'over_40m'];

export function SprintDistanceAnswer({ ctx }: Props) {
    const { t } = ctx;
    return (
        <ChoiceCards
            options={DISTANCES.map((d) => ({
                id: d,
                title: t(`sprint_context.distance_${d}`),
                subtitle: t(`sprint_context.distance_${d}_example`),
            }))}
            value={ctx.state.sprint_distance ?? undefined}
            onSelect={(id) => {
                const distance = id as SprintDistance;
                ctx.commit(() => {
                    ctx.set((s) => writeSprintDistance(s, { distance }));
                    ctx.answer(t(`sprint_context.distance_${distance}`));
                });
            }}
        />
    );
}

// ── environment ──────────────────────────────────────────────────────────

export function EnvironmentAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    const { i18n } = useTranslation();
    const envs = rt.data.environments ?? [];
    const [selected, setSelected] = useState<string[]>(() => ctx.state.environmentIds);
    const label = (id: string) => {
        const env = envs.find((e) => e.id === id);
        return env ? env.name_i18n?.[i18n.language] ?? env.slug : id;
    };

    function confirm() {
        // MultiChips liefert die Optionsreihenfolge; nur noch existierende Orte
        const chosen = envs.filter((e) => selected.includes(e.id));
        if (chosen.length === 0) return;
        ctx.commit(() => {
            ctx.set((s) => writeEnvironments(s, { environments: chosen.map((e) => ({ id: e.id, slug: e.slug })) }));
            onboardingEvents.environmentsSelected(ctx.variant);
            ctx.answer(chosen.map((e) => label(e.id)).join(', '));
        });
    }

    return (
        <DataGate ready={!!rt.data.environments} error={rt.data.baseError} onRetry={rt.data.reload}>
            <MultiChips
                options={envs.map((e) => ({
                    id: e.id,
                    label: label(e.id),
                    icon: <Ionicons name={ENV_ICONS[e.slug] ?? 'location-outline'} size={16} color={selected.includes(e.id) ? Cyan[500] : Colors.dark.textMuted} />,
                }))}
                value={selected.filter((id) => envs.some((e) => e.id === id))}
                onChange={setSelected}
                confirmLabel={t('chat_onboarding.continue')}
                onConfirm={confirm}
                minSelected={1}
            />
        </DataGate>
    );
}

// ── equipment_<ort> (pro gewähltem Ort, Geräte wie environment_equipments) ──

/** Feste Frage-Reihenfolge der Orte; Knoten-IDs equipment_gym/_home/_outdoor. */
export const EQUIPMENT_ENV_ORDER = ['gym', 'home', 'outdoor'] as const;
export type EquipmentEnvSlug = (typeof EQUIPMENT_ENV_ORDER)[number];

export function envIdOf(s: OnboardingState, slug: string): string | null {
    const i = s.environmentSlugs.indexOf(slug);
    return i >= 0 ? s.environmentIds[i] ?? null : null;
}

/** Coach-Text je Ort: Gym fragt „Passt?“, Zuhause/Outdoor zeigen direkt das Raster. */
export function equipmentQuestionKeys(slug: EquipmentEnvSlug): string[] {
    if (slug === 'gym') return ['chat_onboarding.equipment_gym', 'chat_onboarding.equipment_gym_question'];
    return [`chat_onboarding.equipment_${slug}_question`];
}

export function EnvEquipmentAnswer({ ctx, slug }: Props & { slug: EquipmentEnvSlug }) {
    const { t } = ctx;
    const environmentId = envIdOf(ctx.state, slug);
    const { items, error, retry, getLabel } = useEnvironmentEquipment(environmentId);
    const [stage, setStage] = useState<'ask' | 'grid'>(slug === 'gym' ? 'ask' : 'grid');
    // Abweichungen von der Vorauswahl (kein Effect nötig, wenn die Liste nachlädt)
    const [flipped, setFlipped] = useState<Set<string>>(() => new Set());

    const available = (items ?? []).map((e) => e.id);
    const prefill = new Set(environmentId ? envEquipmentPrefill(ctx.state, environmentId, available) : []);
    const selected = new Set(available.filter((id) => prefill.has(id) !== flipped.has(id)));

    function toggle(id: string) {
        setFlipped((cur) => {
            const next = new Set(cur);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    function save(ids: string[], label: string, mode: 'ok' | 'custom') {
        if (!environmentId || !items) return;
        ctx.commit(() => {
            ctx.set((s) => writeEnvEquipment(s, { environmentId, available, selected: ids }));
            trackChat(ctx.variant, 'onboarding_equipment_selected', equipmentProps(slug, mode, available.length, ids.length));
            ctx.answer(label);
        });
    }

    return (
        <DataGate ready={!!items} error={error} onRetry={retry}>
            {stage === 'grid' ? (
                <EquipmentGrid
                    items={items ?? []}
                    selected={selected}
                    onToggle={toggle}
                    getLabel={getLabel}
                    onConfirm={() => save([...selected], t('chat_onboarding.equipment_count', { n: selected.size }), 'custom')}
                />
            ) : (
                <ChoiceCards
                    options={[
                        { id: 'ok', title: t('chat_onboarding.equipment_ok') },
                        { id: 'edit', title: t('chat_onboarding.equipment_edit') },
                    ]}
                    onSelect={(id) => {
                        if (id === 'ok') {
                            // „Passt“ = alle Gym-Geräte, wie der klassische Step ohne Abwahl
                            save(available, t('chat_onboarding.equipment_ok'), 'ok');
                            return;
                        }
                        setStage('grid');
                        ctx.say([t('chat_onboarding.equipment_grid_prompt')], { user: t('chat_onboarding.equipment_edit') });
                    }}
                />
            )}
        </DataGate>
    );
}

// ── workout_days ─────────────────────────────────────────────────────────

/** Grenzen wie workout-prefs-step (min … Workout-Cap + Session-Allowance). */
export function workoutDayBounds(s: OnboardingState): { min: number; max: number } {
    const res = validateWorkoutDays([], s.weekly_schedule, s.pillarLevels, s.sprints_covered_by_club ?? false);
    return res.ok ? { min: 0, max: 7 } : { min: res.min, max: res.max };
}

/** Sport-Termine der Woche als farbiger Ring im DayPicker (Training vs. Spiel/Wettkampf). */
function sportDayMarksOf(s: OnboardingState, t: TFunction): Partial<Record<number, SportDayMark>> {
    const marks: Partial<Record<number, SportDayMark>> = {};
    for (const session of s.weekly_schedule?.sessions ?? []) {
        const tone = session.type === 'team_training' ? 'training' : 'competition';
        // Wettkampf schlägt Training, falls ein Tag doppelt vorkommt
        if (marks[session.day_of_week]?.tone === 'competition') continue;
        marks[session.day_of_week] = { tone, label: sessionTypeLabel(t, s.sport_slug, session.type) };
    }
    return marks;
}

/** Coach-Zeile zu den markierten Tagen: welche Farbe was ist + kurze Einheit an Sport-Tagen. */
export function sportMarksHint(s: OnboardingState, t: TFunction): string | null {
    const sessions = s.weekly_schedule?.sessions ?? [];
    if (sessions.length === 0) return null;
    const kind = getSportKind(s.sport_slug);
    const parts: string[] = [];
    if (sessions.some((x) => x.type === 'team_training')) {
        parts.push(t(kind === 'match' ? 'chat_onboarding.workout_marks_training' : 'chat_onboarding.workout_marks_training_other'));
    }
    if (sessions.some((x) => x.type !== 'team_training')) {
        // Spieltage gibt es nur bei Saison-Sport (match)
        parts.push(t('chat_onboarding.workout_marks_competition'));
    }
    parts.push(t('chat_onboarding.workout_marks_short'));
    return parts.join(' ');
}

export function WorkoutDaysAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [days, setDays] = useState<number[]>(() => ctx.state.preferred_workout_days ?? []);
    const [error, setError] = useState<string | null>(null);

    function confirm() {
        const s = ctx.state;
        const res = validateWorkoutDays(days, s.weekly_schedule, s.pillarLevels, s.sprints_covered_by_club ?? false);
        if (!res.ok) {
            trackChat(ctx.variant, 'onboarding_workout_days_rejected', workoutDaysRejectedProps(days.length, res.reason, res.min, res.max));
            // Coach erklärt statt Dialog
            setError(res.reason === 'too_few'
                ? t('chat_onboarding.workout_too_few', { min: res.min })
                : t('chat_onboarding.workout_too_many', { max: res.max }));
            return;
        }
        ctx.commit(() => {
            ctx.set((st) => writeWorkoutDays(st, { days }));
            trackChat(ctx.variant, 'onboarding_workout_days_selected', workoutDaysProps(useOnboardingStore.getState()));
            ctx.answer(dayList(t, days));
        });
    }

    return (
        <DayPicker
            value={days}
            onChange={(next) => { setDays(next); setError(null); }}
            marks={sportDayMarksOf(ctx.state, t)}
            onConfirm={confirm}
            error={error}
        />
    );
}

// ── week_plan (Dauer + Ort je Athletik-Tag, wie training-day-editor) ─────

const DURATIONS: DurationMinutes[] = [30, 45, 60, 90];

function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress(): void; icon?: ReactNode }) {
    return (
        <TouchableOpacity
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: active }}
            activeOpacity={0.7}
            onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onPress();
            }}
            style={[styles.chip, active && styles.chipOn]}
        >
            {icon}
            <JempText type="body-sm" color={active ? Colors.dark.text : Colors.dark.textMuted} style={styles.chipLabel}>
                {label}
            </JempText>
        </TouchableOpacity>
    );
}

export function WeekPlanAnswer({ ctx }: Props) {
    const { t, rt } = ctx;
    const { i18n } = useTranslation();
    const [plan, setPlan] = useState<WeekPlanDay[]>(() => weekPlanDefaults(ctx.state));
    const envs = (rt.data.environments ?? []).filter((e) => ctx.state.environmentIds.includes(e.id));
    const multiEnv = ctx.state.environmentIds.length > 1;
    const sessions = ctx.state.weekly_schedule?.sessions ?? [];
    const envLabel = (id: string) => {
        const env = envs.find((e) => e.id === id);
        return env ? env.name_i18n?.[i18n.language] ?? env.slug : id;
    };

    function update(day: number, patch: Partial<WeekPlanDay>) {
        setPlan((cur) => cur.map((d) => (d.day === day ? { ...d, ...patch } : d)));
    }

    /** Hinweis an Tagen mit Sport-Termin: „Vereinstraining – kurze Einheit empfohlen“ */
    function sportHint(day: number): { text: string; color: string } | null {
        const session = sessions.find((x) => x.day_of_week === day && x.type !== 'team_training')
            ?? sessions.find((x) => x.day_of_week === day);
        if (!session) return null;
        const training = session.type === 'team_training';
        const type = training && getSportKind(ctx.state.sport_slug) === 'match'
            ? t('chat_onboarding.week_plan_club_training')
            : sessionTypeLabel(t, ctx.state.sport_slug, session.type);
        return {
            text: t('chat_onboarding.week_plan_short_hint', { type }),
            color: MARK_COLORS[training ? 'training' : 'competition'],
        };
    }

    function confirm() {
        ctx.commit(() => {
            ctx.set((s) => writeWeekPlan(s, { days: plan }));
            trackChat(ctx.variant, 'onboarding_week_plan_set', weekPlanProps(useOnboardingStore.getState(), plan));
            const summary = plan.map((d) => {
                const base = `${dayShort(t, d.day)} ${t('chat_onboarding.duration_option', { n: d.minutes })}`;
                return multiEnv && d.environmentId ? `${base} · ${envLabel(d.environmentId)}` : base;
            });
            ctx.answer(summary.join(', '));
        });
    }

    return (
        <DataGate ready={!multiEnv || !!rt.data.environments} error={rt.data.baseError} onRetry={rt.data.reload}>
            <View style={styles.stack}>
                {plan.map((d) => {
                    const hint = sportHint(d.day);
                    return (
                        <View key={d.day} style={styles.planRow}>
                            <View style={styles.planHead}>
                                <JempText type="body-sm" color={Colors.dark.text} style={styles.planDay}>{dayShort(t, d.day)}</JempText>
                                {hint ? <JempText type="caption" color={hint.color} style={styles.planHint}>{hint.text}</JempText> : null}
                            </View>
                            <View style={styles.chipRow}>
                                {DURATIONS.map((m) => (
                                    <Chip
                                        key={m}
                                        label={t('chat_onboarding.duration_option', { n: m })}
                                        active={d.minutes === m}
                                        onPress={() => update(d.day, { minutes: m })}
                                    />
                                ))}
                            </View>
                            {multiEnv ? (
                                <View style={styles.chipRow}>
                                    {envs.map((e) => {
                                        const active = d.environmentId === e.id;
                                        return (
                                            <Chip
                                                key={e.id}
                                                label={envLabel(e.id)}
                                                active={active}
                                                // Nochmal tippen = ohne festen Ort, wie im training-day-editor
                                                onPress={() => update(d.day, { environmentId: active ? null : e.id })}
                                                icon={<Ionicons name={ENV_ICONS[e.slug] ?? 'location-outline'} size={14} color={active ? Cyan[500] : Colors.dark.textMuted} />}
                                            />
                                        );
                                    })}
                                </View>
                            ) : null}
                        </View>
                    );
                })}
                {plan.some((d) => d.minutes <= 45) ? (
                    <JempText type="caption" color={Colors.dark.textSubtle}>{t('day_duration.short_hint')}</JempText>
                ) : null}
                <GradientButton label={t('chat_onboarding.continue')} onPress={confirm} />
            </View>
        </DataGate>
    );
}

const styles = StyleSheet.create({
    stack: { gap: 12 },
    summary: {
        gap: 10,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 16,
        backgroundColor: Colors.dark.cardElevated,
    },
    summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    dots: { flexDirection: 'row', gap: 5 },
    dot: {
        width: 9,
        height: 9,
        borderRadius: 4.5,
        backgroundColor: 'rgba(255,255,255,0.15)',
    },
    dotOn: { backgroundColor: Cyan[500] },
    planRow: {
        gap: 10,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 16,
        backgroundColor: Colors.dark.cardElevated,
    },
    planHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    planDay: { fontFamily: Fonts.satoshiBold, minWidth: 28 },
    planHint: { flex: 1 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 100,
        borderWidth: 1.5,
        borderColor: 'transparent',
        backgroundColor: Colors.dark.surface,
    },
    chipOn: { borderColor: Cyan[500] },
    chipLabel: { fontFamily: Fonts.satoshiMedium },
});
