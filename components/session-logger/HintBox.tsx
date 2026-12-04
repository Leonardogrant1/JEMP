import { JempText } from '@/components/jemp-text';
import { Colors, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { exerciseHint, hintOpenByDefault } from '@/lib/exercise-hint';
import { useCompletedSessionCountQuery } from '@/queries/use-completed-session-count-query';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import { useHintPrefsStore } from '@/stores/hint-prefs-store';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

/** Zweizeiliger Ausführungs-Hinweis über der Satz-Tabelle, einklappbar (Spec §4.5a). */
export function HintBox({ exercise }: { exercise: FlatExercise }) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { data: completedSessions } = useCompletedSessionCountQuery();
    const manualOpen = useHintPrefsStore(s => s.manualOpen);
    const setManualOpen = useHintPrefsStore(s => s.setManualOpen);

    const hint = exerciseHint(exercise);
    if (!hint) return null;

    const open = hintOpenByDefault(completedSessions, manualOpen);

    return (
        <Pressable
            style={[styles.box, { backgroundColor: theme.cardElevated }]}
            onPress={() => setManualOpen(!open)}
        >
            <Ionicons name="information-circle-outline" size={16} color={GradientMid} style={styles.icon} />
            <View style={styles.text}>
                {open ? (
                    <>
                        <JempText type="body-sm" color={theme.text}>
                            {t(`hint.${hint.case}.line1` as any, hint.params)}
                        </JempText>
                        <JempText type="caption" color={theme.textMuted}>
                            {t(`hint.${hint.case}.line2` as any, hint.params)}
                        </JempText>
                    </>
                ) : (
                    <JempText type="caption" color={theme.textMuted}>{t('hint.collapsed' as any)}</JempText>
                )}
            </View>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={theme.textMuted} style={styles.icon} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    box: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
    icon: { marginTop: 1 },
    text: { flex: 1, gap: 2 },
});
