import { JempText } from '@/components/jemp-text';
import { ShareButton } from '@/components/share/ShareButton';
import { Colors, GradientMid } from '@/constants/theme';
import { useBottomSheetAnimation } from '@/hooks/use-bottom-sheet-animation';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Nach dem Speichern eines Assessments: Ergebnis groß, Verbesserung zum
 * letzten Mal, „Ergebnis teilen" (öffnet die Story-Vorschau) oder „Fertig".
 * Optik = exercise-actions-menu (Slide + Backdrop-Fade, Einstieg über onShow).
 */
export function AssessmentResultSheet({ visible, value, improvement, unlockedExercises = 0, onShare, onDone }: {
    visible: boolean;
    value: string;
    improvement: string | null;
    /** Durch den Level-Anstieg neu verfügbare Übungen der Kategorie */
    unlockedExercises?: number;
    onShare: () => void;
    onDone: () => void;
}) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    const { enter, close, sheetStyle, backdropStyle } = useBottomSheetAnimation();

    function handleShow() {
        enter({ reset: true });
    }

    return (
        <Modal transparent visible={visible} statusBarTranslucent animationType="none" onShow={handleShow} onRequestClose={() => close(onDone)}>
            <Reanimated.View style={[styles.backdrop, backdropStyle]}>
                <Pressable style={styles.backdropPressable} onPress={() => close(onDone)}>
                    <Pressable onPress={(e) => e.stopPropagation()}>
                        <Reanimated.View style={[styles.sheet, { backgroundColor: theme.surface }, sheetStyle]}>
                            <View style={[styles.content, { paddingBottom: insets.bottom + 12 }]}>
                                <View style={[styles.handle, { backgroundColor: theme.borderDivider }]} />

                                <View style={styles.result}>
                                    <JempText type="caption" color={theme.textMuted}>{t('assessment_share.your_result' as any).toUpperCase()}</JempText>
                                    <JempText type="hero" style={styles.value} numberOfLines={1} adjustsFontSizeToFit>{value}</JempText>
                                    {improvement && (
                                        <View style={styles.improvement}>
                                            <Ionicons name="trending-up" size={16} color={GradientMid} />
                                            <JempText type="body-sm" color={GradientMid}>{improvement}</JempText>
                                        </View>
                                    )}
                                </View>

                                {unlockedExercises > 0 && (
                                    <View style={[styles.unlocked, { backgroundColor: theme.cardElevated, borderColor: theme.borderCard }]}>
                                        <Ionicons name="lock-open" size={18} color={GradientMid} />
                                        <View style={styles.unlockedText}>
                                            <JempText type="body-l" color={theme.text}>
                                                {unlockedExercises === 1
                                                    ? t('assessment_share.unlocked_one')
                                                    : t('assessment_share.unlocked_other', { count: unlockedExercises })}
                                            </JempText>
                                            <JempText type="body-sm" color={theme.textMuted}>{t('assessment_share.unlocked_hint')}</JempText>
                                        </View>
                                    </View>
                                )}

                                <ShareButton
                                    label={t('assessment_share.share' as any)}
                                    onPress={() => close(onShare)}
                                    delay={350}
                                    textColor={theme.text}
                                    idleColor={theme.cardElevated}
                                    borderColor={theme.borderCard}
                                />
                                <Pressable onPress={() => close(onDone)} hitSlop={8} style={styles.done} accessibilityRole="button">
                                    <JempText type="button" color={theme.textMuted}>{t('assessment_share.done' as any)}</JempText>
                                </Pressable>
                            </View>
                        </Reanimated.View>
                    </Pressable>
                </Pressable>
            </Reanimated.View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
    backdropPressable: { flex: 1, justifyContent: 'flex-end' },
    sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
    content: { paddingTop: 12, paddingHorizontal: 20, gap: 20 },
    handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
    result: { alignItems: 'center', gap: 8, paddingVertical: 8 },
    value: { fontVariant: ['tabular-nums'] },
    improvement: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        height: 32, borderRadius: 16, paddingHorizontal: 12, backgroundColor: `${GradientMid}26`,
    },
    done: { alignSelf: 'center', paddingVertical: 4 },
    unlocked: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12,
    },
    unlockedText: { flex: 1, gap: 2 },
});
