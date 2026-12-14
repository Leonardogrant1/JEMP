import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { JempText } from '@/components/jemp-text';
import { LOAD_COLORS } from '@/components/plan-generation/WeekLoadSummary';
import { Colors, Electric, Fonts, GRADIENT } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

// 1 = Montag … 7 = Sonntag, wie day_of_week im Store
const DAY_KEYS = [
    'onboarding.workout_prefs_day_mon',
    'onboarding.workout_prefs_day_tue',
    'onboarding.workout_prefs_day_wed',
    'onboarding.workout_prefs_day_thu',
    'onboarding.workout_prefs_day_fri',
    'onboarding.workout_prefs_day_sat',
    'onboarding.workout_prefs_day_sun',
] as const;

const CIRCLE = 40;

/**
 * Sport-Termin an einem Tag: Ring + leichte Tönung um den Kreis, Training und
 * Spiel/Wettkampf in je eigener Farbe (kein Icon, keine Legende — der Coach
 * erklärt die Farben). label = Typ für Screenreader („Training“, „Spiel“ …).
 */
export type SportDayMark = { tone: 'training' | 'competition'; label: string };

export const MARK_COLORS: Record<SportDayMark['tone'], string> = {
    // Training neutral (gestrichelter Ring) — Lila passte nicht ins Design (Leonardo 14.12.)
    training: Colors.dark.textMuted,
    // Orange der Belastungsanzeige (kein eigenes Theme-Token; Gelb ist tabu)
    competition: LOAD_COLORS.high,
};

type Props = {
    value: number[];
    onChange(days: number[]): void;
    /** Sport-Termine pro Wochentag (1–7) — farbiger Ring um den Kreis */
    marks?: Partial<Record<number, SportDayMark>>;
    onConfirm(): void;
    /** Coach-Hinweis unter dem Zähler, z. B. bei zu vielen Tagen */
    error?: string | null;
    /** Alternative Antwort, z. B. „Keine festen Tage“ */
    extraOption?: { label: string; onPress(): void };
    /** Nicht wählbare Tage (z. B. Spieltage bei der Trainingsfrage) — Tippen wird ignoriert */
    locked?: number[];
};

export function DayPicker({ value, onChange, marks = {}, onConfirm, error, extraOption, locked = [] }: Props) {
    const { t } = useTranslation();
    const selected = new Set(value);
    const count = selected.size;

    function toggle(day: number) {
        if (locked.includes(day)) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const next = new Set(selected);
        if (next.has(day)) next.delete(day);
        else next.add(day);
        onChange([...next].sort((a, b) => a - b));
    }

    const counter = count === 0
        ? t('chat_onboarding.days_per_week_none')
        : count === 1
            ? t('chat_onboarding.days_per_week_one')
            : t('chat_onboarding.days_per_week_other', { n: count });

    return (
        <View style={styles.root}>
            <View style={styles.days}>
                {DAY_KEYS.map((key, i) => {
                    const day = i + 1;
                    const isOn = selected.has(day);
                    const mark = marks[day];
                    const label = t(key);
                    const ring = mark ? MARK_COLORS[mark.tone] : null;
                    return (
                        <View key={day} style={styles.dayCol}>
                        <TouchableOpacity
                            accessibilityRole="checkbox"
                            accessibilityLabel={mark ? `${label}, ${mark.label}` : label}
                            accessibilityState={{ checked: isOn, disabled: locked.includes(day) }}
                            activeOpacity={locked.includes(day) ? 1 : 0.7}
                            onPress={() => toggle(day)}
                            style={[
                                styles.circle,
                                !isOn && styles.circleOff,
                                ring && { borderColor: ring, borderWidth: 2 },
                                mark?.tone === 'training' && styles.ringDashed,
                                ring && !isOn && { backgroundColor: `${ring}26` },
                                // Gesperrt (z. B. Spieltag bei der Trainingsfrage): leicht gedimmt
                                locked.includes(day) && styles.locked,
                            ]}
                        >
                            {isOn ? (
                                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                            ) : null}
                            <JempText type="body-sm" color={isOn ? '#fff' : ring ?? Colors.dark.textMuted} style={styles.dayLabel}>
                                {label.slice(0, 2)}
                            </JempText>
                        </TouchableOpacity>
                        {/* Sichtbarer Hinweis unter dem Kreis, was an dem Tag schon ansteht */}
                        <JempText type="caption" color={mark ? ring ?? Colors.dark.textSubtle : 'transparent'} style={styles.markCaption} numberOfLines={1}>
                            {mark ? mark.label : ' '}
                        </JempText>
                        </View>
                    );
                })}
            </View>

            <JempText type="body-sm" color={count > 0 ? Colors.dark.text : Colors.dark.textSubtle} style={styles.counter}>
                {counter}
            </JempText>

            {error ? (
                <Animated.View entering={FadeIn.duration(200)} style={styles.error} accessibilityLiveRegion="polite">
                    <Ionicons name="information-circle" size={16} color={Electric[400]} />
                    <JempText type="body-sm" color={Colors.dark.textMuted} style={styles.errorText}>{error}</JempText>
                </Animated.View>
            ) : null}

            <GradientButton label={t('chat_onboarding.continue')} onPress={onConfirm} disabled={count === 0} />

            {extraOption ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={extraOption.label}
                    onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        extraOption.onPress();
                    }}
                    hitSlop={8}
                    style={styles.extra}
                >
                    <JempText type="body-sm" color={Colors.dark.textMuted} style={styles.extraText}>{extraOption.label}</JempText>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 14 },
    days: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    circle: {
        width: CIRCLE,
        height: CIRCLE,
        borderRadius: CIRCLE / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    locked: { opacity: 0.5 },
    dayCol: { alignItems: 'center', gap: 4, width: CIRCLE + 6 },
    ringDashed: { borderStyle: 'dashed' },
    markCaption: { fontSize: 10, lineHeight: 12 },
    circleOff: {
        backgroundColor: Colors.dark.cardElevated,
    },
    dayLabel: { fontFamily: Fonts.satoshiBold },
    counter: { textAlign: 'center' },
    error: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: Colors.dark.surface,
    },
    errorText: { flex: 1 },
    extra: { alignSelf: 'center', paddingVertical: 4 },
    extraText: { textDecorationLine: 'underline' },
});
