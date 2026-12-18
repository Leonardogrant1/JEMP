import { JempText } from '@/components/jemp-text';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { DELOAD_WEEK_INDEX } from '@/lib/swap-targets';
import type { PlanSession } from '@/providers/plan-provider';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

// Erholungswoche (v3, Woche 4): dieselben Übungen wie in Woche 3 mit halben
// Sätzen und etwas weniger Gewicht (18.12.). Badge in der Wochenübersicht,
// Banner oben in jeder Einheit der Woche, einmaliger Hinweis beim ersten Öffnen.

/** Gehört die Einheit zur Erholungswoche (Vorlage mit week_index 4, nur v3)? */
export function isRecoveryWeekSession(planSessionId: string | null | undefined, planSessions: PlanSession[]): boolean {
    if (!planSessionId) return false;
    return planSessions.find(ps => ps.id === planSessionId)?.week_index === DELOAD_WEEK_INDEX;
}

export function RecoveryWeekBadge() {
    const { t } = useTranslation();
    return (
        <View style={[styles.badge, { backgroundColor: `${GradientMid}18`, borderColor: `${GradientMid}55` }]}>
            <Ionicons name="leaf-outline" size={12} color={GradientMid} />
            <JempText type="caption" color={GradientMid}>{t('plan.recovery_week_title')}</JempText>
        </View>
    );
}

export function RecoveryWeekBanner() {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    return (
        <View style={[styles.banner, { backgroundColor: `${GradientMid}18`, borderColor: `${GradientMid}55` }]}>
            <Ionicons name="leaf-outline" size={16} color={GradientMid} />
            <View style={styles.bannerText}>
                <JempText type="caption" color={GradientMid}>{t('plan.recovery_week_title')}</JempText>
                <JempText type="caption" color={theme.textMuted}>{t('plan.recovery_week_banner')}</JempText>
            </View>
        </View>
    );
}

const POINTS = [1, 2, 3] as const;

/** Einmaliger Hinweis zu Beginn der Erholungswoche. Schließt nur über „Verstanden". */
export function RecoveryWeekModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    if (!visible) return null;
    return (
        <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={[styles.card, { backgroundColor: theme.cardElevated, borderColor: theme.borderCard }]}>
                    <Ionicons name="leaf-outline" size={40} color={GradientMid} />
                    <JempText type="h2" style={styles.centerText}>{t('plan.recovery_week_intro_title')}</JempText>
                    <View style={styles.points}>
                        {POINTS.map(n => (
                            <View key={n} style={styles.point}>
                                <View style={styles.bullet} />
                                <JempText type="body-sm" color={theme.textMuted} style={styles.pointText}>
                                    {t(`plan.recovery_week_point${n}` as any)}
                                </JempText>
                            </View>
                        ))}
                    </View>
                    <Pressable onPress={onClose} accessibilityRole="button" style={styles.btn}>
                        <LinearGradient colors={[Cyan[500], Electric[500]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btnGradient}>
                            <JempText type="button" color="#fff">{t('block_intro.understood' as any)}</JempText>
                        </LinearGradient>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    badge: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, borderWidth: 1,
    },
    banner: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 8,
        paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
    },
    bannerText: { flex: 1, gap: 2 },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    card: { alignSelf: 'stretch', borderRadius: 24, borderWidth: 1, padding: 24, gap: 16, alignItems: 'center' },
    centerText: { textAlign: 'center' },
    points: { alignSelf: 'stretch', gap: 12 },
    point: { flexDirection: 'row', gap: 10 },
    bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: GradientMid, marginTop: 7 },
    pointText: { flex: 1 },
    btn: { alignSelf: 'stretch', borderRadius: 100, overflow: 'hidden', marginTop: 4 },
    btnGradient: { height: 52, alignItems: 'center', justifyContent: 'center' },
});
