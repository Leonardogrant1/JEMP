import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { JempText } from '@/components/jemp-text';
import { NumberWheel } from '@/components/ui/number-wheel';
import { Colors } from '@/constants/theme';
import { isValidCompetitionDate } from '@/lib/chat-onboarding/schedule';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

type Props = {
    onConfirm(iso: string): void;
};

function toIso(y: number, m: number, d: number): string {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// 31. Februar o. Ä. ausschließen — Date rollt sonst stillschweigend in den Folgemonat
function existsInCalendar(y: number, m: number, d: number): boolean {
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

// Wettkampfdatum: frühestens heute, höchstens 12 Monate voraus
export function CompetitionDatePicker({ onConfirm }: Props) {
    const { t, i18n } = useTranslation();
    // Einmal beim Mount festhalten — sonst verschiebt ein Re-Render um Mitternacht die Grenzen
    const [today] = useState(() => new Date());
    const thisYear = today.getFullYear();

    const [day, setDay] = useState(today.getDate());
    const [month, setMonth] = useState(today.getMonth() + 1);
    const [year, setYear] = useState(thisYear);

    function monthLabel(m: number): string {
        return new Date(2000, m - 1, 1).toLocaleDateString(i18n.language, { month: 'short' });
    }

    const iso = toIso(year, month, day);
    const valid = existsInCalendar(year, month, day) && isValidCompetitionDate(iso, today);

    return (
        <View style={styles.root}>
            <View style={styles.row}>
                <View style={styles.field}>
                    <JempText type="caption" color={Colors.dark.textMuted} style={styles.label}>
                        {t('chat_onboarding.date_label_day')}
                    </JempText>
                    <NumberWheel initialValue={day} min={1} max={31} extendable={false} visibleItems={3} onChange={setDay} />
                </View>
                <View style={styles.field}>
                    <JempText type="caption" color={Colors.dark.textMuted} style={styles.label}>
                        {t('chat_onboarding.date_label_month')}
                    </JempText>
                    <NumberWheel
                        initialValue={month}
                        min={1}
                        max={12}
                        extendable={false}
                        visibleItems={3}
                        formatLabel={monthLabel}
                        onChange={setMonth}
                    />
                </View>
                <View style={[styles.field, styles.yearField]}>
                    <JempText type="caption" color={Colors.dark.textMuted} style={styles.label}>
                        {t('chat_onboarding.date_label_year')}
                    </JempText>
                    <NumberWheel
                        initialValue={year}
                        min={thisYear}
                        max={thisYear + 1}
                        extendable={false}
                        visibleItems={3}
                        onChange={setYear}
                    />
                </View>
            </View>

            <JempText
                type="body-sm"
                color={Colors.dark.textSubtle}
                style={[styles.hint, valid && styles.hintHidden]}
                accessibilityElementsHidden={valid}
            >
                {t('chat_onboarding.date_invalid')}
            </JempText>

            <GradientButton label={t('chat_onboarding.date_confirm')} onPress={() => onConfirm(iso)} disabled={!valid} />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 12 },
    row: { flexDirection: 'row', gap: 10 },
    field: { flex: 1, gap: 6 },
    yearField: { flex: 1.3 },
    label: {
        textAlign: 'center',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
    hint: { textAlign: 'center' },
    // Platz reservieren, damit der Button beim Ein-/Ausblenden nicht springt
    hintHidden: { opacity: 0 },
});
