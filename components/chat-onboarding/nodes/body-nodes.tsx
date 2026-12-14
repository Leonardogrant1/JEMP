// Antwort-Widgets Kapitel 4 · Dein Körper (Geburtstag, Größe, Gewicht) plus
// Erinnerungen und Bewertung — vorher Vollbild-Screens, jetzt im Chat-Dock
import { JempText } from '@/components/jemp-text';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { LinkButton } from '@/components/chat-onboarding/widgets/link-button';
import { UnitToggle } from '@/components/chat-onboarding/widgets/unit-toggle';
import { WheelColumn } from '@/components/chat-onboarding/widgets/wheel-column';
import { Colors, Electric } from '@/constants/theme';
import { useDelayedStoreReview } from '@/hooks/use-delayed-store-review';
import { formatBirthDate } from '@/lib/chat-onboarding/answer-labels';
import { writeBirthDate, writeHeight, writeWeight } from '@/lib/chat-onboarding/writes';
import { ageOn, BIRTH_MIN_YEAR, birthDateError, birthMaxYear, birthPartsFromIso, type BirthParts } from '@/lib/birth-date';
import {
    cmToFtIn, DEFAULT_HEIGHT_CM, DEFAULT_WEIGHT_KG, formatHeight, ftInToCm, HEIGHT_CM_RANGE,
    HEIGHT_FT_RANGE, HEIGHT_IN_RANGE, kgToLb, lbToKg, WEIGHT_KG_RANGE, WEIGHT_LB_RANGE, type UnitSystem,
} from '@/lib/body-units';
import { onboardingEvents } from '@/lib/onboarding-events';
import { devError } from '@/utils/dev-log';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { AskCtx } from '../flow-types';

type Props = { ctx: AskCtx };

function Hint({ text }: { text: string }) {
    return (
        <Animated.View entering={FadeIn.duration(200)} style={styles.hint} accessibilityLiveRegion="polite">
            <Ionicons name="information-circle" size={16} color={Electric[400]} />
            <JempText type="body-sm" color={Colors.dark.textMuted} style={styles.hintText}>{text}</JempText>
        </Animated.View>
    );
}

// ── birthday (Validierung wie BirthdayStep: echter Tag, mindestens 13) ──

export function BirthdayAnswer({ ctx }: Props) {
    const { t } = ctx;
    const { i18n } = useTranslation();
    const [parts, setParts] = useState<BirthParts>(() => birthPartsFromIso(ctx.state.birth_date));
    const error = birthDateError(parts);
    const update = (p: Partial<BirthParts>) => setParts((cur) => ({ ...cur, ...p }));
    const monthLabel = (m: number) => new Date(2000, m - 1, 1).toLocaleDateString(i18n.language, { month: 'short' });

    function confirm() {
        if (birthDateError(parts)) return;
        ctx.commit(() => {
            ctx.set((s) => writeBirthDate(s, parts));
            // Alter + Altersgruppe als Person-Property, einmal beim Bestätigen
            onboardingEvents.ageSelected(ctx.variant);
            ctx.answer(
                t('chat_onboarding.birthday_answer', { date: formatBirthDate(parts, i18n.language), age: ageOn(parts) }),
                [],
                { sensitive: true },
            );
        });
    }

    return (
        <View style={styles.stack}>
            <View style={styles.row}>
                <WheelColumn
                    label={t('onboarding.birthday_label_day')}
                    initialValue={parts.day}
                    min={1}
                    max={31}
                    onChange={(day) => update({ day })}
                />
                <WheelColumn
                    label={t('onboarding.birthday_label_month')}
                    initialValue={parts.month}
                    min={1}
                    max={12}
                    formatLabel={monthLabel}
                    onChange={(month) => update({ month })}
                />
                <WheelColumn
                    label={t('onboarding.birthday_label_year')}
                    initialValue={parts.year}
                    min={BIRTH_MIN_YEAR}
                    max={birthMaxYear()}
                    onChange={(year) => update({ year })}
                    flex={1.3}
                />
            </View>
            {error ? (
                <Hint text={t(error === 'too_young' ? 'chat_onboarding.birthday_too_young' : 'chat_onboarding.birthday_invalid')} />
            ) : null}
            <GradientButton label={t('chat_onboarding.continue')} onPress={confirm} disabled={!!error} />
        </View>
    );
}

// ── height (Bereiche + Umrechnung wie BodyStep, gespeichert in cm) ──────

export function HeightAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [system, setSystem] = useState<UnitSystem>(ctx.state.unit_system === 'imperial' ? 'imperial' : 'metric');
    const [cm, setCm] = useState(ctx.state.height_in_cm ?? DEFAULT_HEIGHT_CM);
    // ft/in-Räder nie bewegt → cm unverändert speichern (ft/in → cm wäre verlustbehaftet)
    const [imperialTouched, setImperialTouched] = useState(false);
    const { ft, inch } = cmToFtIn(cm);
    const setFromFtIn = (nextFt: number, nextInch: number) => {
        setImperialTouched(true);
        setCm(ftInToCm(nextFt, nextInch));
    };

    function confirm() {
        ctx.commit(() => {
            // Größe und Gewicht schreiben beide unit_system: das Gewicht startet mit der
            // Wahl von hier und gewinnt, falls dort umgeschaltet wird
            ctx.set((s) => writeHeight(s, system === 'imperial' && imperialTouched ? { system, ft, inch } : { system, cm }));
            ctx.answer(formatHeight(cm, system), [], { sensitive: true });
        });
    }

    return (
        <View style={styles.stack}>
            <UnitToggle value={system} onChange={setSystem} />
            {system === 'imperial' ? (
                <View style={[styles.row, styles.pair]} key="imperial-height">
                    <WheelColumn
                        initialValue={ft}
                        min={HEIGHT_FT_RANGE.min}
                        max={HEIGHT_FT_RANGE.max}
                        formatLabel={(v) => `${v} ft`}
                        onChange={(v) => setFromFtIn(v, inch)}
                    />
                    <WheelColumn
                        initialValue={inch}
                        min={HEIGHT_IN_RANGE.min}
                        max={HEIGHT_IN_RANGE.max}
                        formatLabel={(v) => `${v} in`}
                        onChange={(v) => setFromFtIn(ft, v)}
                    />
                </View>
            ) : (
                <View style={styles.single} key="metric-height">
                    <WheelColumn
                        initialValue={cm}
                        min={HEIGHT_CM_RANGE.min}
                        max={HEIGHT_CM_RANGE.max}
                        formatLabel={(v) => `${v} cm`}
                        // Neuer cm-Wert ist wieder exakt → bis zum nächsten ft/in-Dreh ohne Umrechnung
                        onChange={(v) => { setCm(v); setImperialTouched(false); }}
                    />
                </View>
            )}
            <GradientButton label={t('chat_onboarding.continue')} onPress={confirm} />
        </View>
    );
}

// ── weight (Bereiche + Umrechnung wie BodyStep, gespeichert in kg) ──────

export function WeightAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [system, setSystem] = useState<UnitSystem>(ctx.state.unit_system === 'imperial' ? 'imperial' : 'metric');
    const [kg, setKg] = useState(ctx.state.weight_in_kg ?? DEFAULT_WEIGHT_KG);
    // Gewählter lb-Wert separat: lb → kg → lb ist nicht verlustfrei (Blase zeigt die Auswahl).
    // Auf den Rad-Bereich begrenzt, damit Rad und Blase denselben Wert zeigen
    const [lb, setLb] = useState(() => Math.min(
        WEIGHT_LB_RANGE.max,
        Math.max(WEIGHT_LB_RANGE.min, kgToLb(ctx.state.weight_in_kg ?? DEFAULT_WEIGHT_KG)),
    ));

    function confirm() {
        ctx.commit(() => {
            // Siehe Größe: unit_system von hier gewinnt (startet mit der Wahl bei der Größe)
            ctx.set((s) => writeWeight(s, system === 'metric' ? { system, kg } : { system, lb }));
            ctx.answer(system === 'metric' ? `${kg} kg` : `${lb} lb`, [], { sensitive: true });
        });
    }

    return (
        <View style={styles.stack}>
            <UnitToggle value={system} onChange={setSystem} />
            {system === 'imperial' ? (
                <View style={styles.single} key="imperial-weight">
                    <WheelColumn
                        initialValue={lb}
                        min={WEIGHT_LB_RANGE.min}
                        max={WEIGHT_LB_RANGE.max}
                        formatLabel={(v) => `${v} lb`}
                        onChange={(v) => { setLb(v); setKg(lbToKg(v)); }}
                    />
                </View>
            ) : (
                <View style={styles.single} key="metric-weight">
                    <WheelColumn
                        initialValue={kg}
                        min={WEIGHT_KG_RANGE.min}
                        max={WEIGHT_KG_RANGE.max}
                        formatLabel={(v) => `${v} kg`}
                        onChange={(v) => { setKg(v); setLb(kgToLb(v)); }}
                    />
                </View>
            )}
            <GradientButton label={t('chat_onboarding.continue')} onPress={confirm} />
        </View>
    );
}

// ── notifications (System-Prompt nur nach „Ja“, wie NotificationSetupStep) ──

export function NotificationsAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [pending, setPending] = useState(false);

    function allow() {
        ctx.commit(async () => {
            setPending(true);
            try {
                await onboardingEvents.notificationPermission(ctx.variant);
            } catch (err) {
                devError('Chat-Onboarding: notification permission failed', err);
            }
            ctx.answer(t('chat_onboarding.notifications_yes'));
        });
    }

    return (
        <View style={styles.stack}>
            <GradientButton label={t('chat_onboarding.notifications_yes')} onPress={allow} disabled={pending} />
            {/* Später: kein System-Prompt (die iOS-Abfrage gibt es nur einmal), kein Permission-Event */}
            <LinkButton
                label={t('chat_onboarding.notifications_later')}
                onPress={() => { if (!pending) ctx.commit(() => ctx.answer(t('chat_onboarding.notifications_later'))); }}
            />
        </View>
    );
}

// ── rating (nativer Review-Prompt wie RatingStep) ──────────────────────

export function RatingAnswer({ ctx }: Props) {
    const { t } = ctx;
    // Dock erscheint, sobald die Coach-Blasen stehen — Prompt ~900 ms danach
    useDelayedStoreReview();
    return (
        <GradientButton
            label={t('chat_onboarding.continue')}
            onPress={() => ctx.commit(() => ctx.answer(t('chat_onboarding.continue')))}
        />
    );
}

const styles = StyleSheet.create({
    stack: { gap: 14 },
    row: { flexDirection: 'row', gap: 10 },
    // Räder mittig mit fester Breite — der Einheiten-Wechsel verschiebt nichts
    pair: { alignSelf: 'center', width: '70%' },
    single: { flexDirection: 'row', alignSelf: 'center', width: '50%' },
    hint: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: Colors.dark.surface,
    },
    hintText: { flex: 1 },
});
