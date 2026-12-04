import { JempText } from '@/components/jemp-text';
import { Colors, Cyan, Electric, GradientMid } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { BlockIntroKey } from '@/lib/block-intro';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

// Dieselben Animationen wie bei den Assessments der jeweiligen Säule
const ANIMATIONS: Record<BlockIntroKey, ComponentProps<typeof LottieView>['source']> = {
    warmup: require('@/assets/animations/training-default.json'),
    strength: require('@/assets/animations/strength.json'),
    hypertrophy: require('@/assets/animations/strength.json'),
    plyo_lower: require('@/assets/animations/jump.json'),
    plyo_upper: require('@/assets/animations/upper_plyo.json'),
    sprint: require('@/assets/animations/lower_plyo.json'),
    cod: require('@/assets/animations/lower_plyo.json'),
    conditioning: require('@/assets/animations/lower_plyo.json'),
    mobility: require('@/assets/animations/mobility.json'),
    accessory: require('@/assets/animations/strength.json'),
    core: require('@/assets/animations/strength.json'),
    optional: require('@/assets/animations/training-default.json'),
    cooldown: require('@/assets/animations/cooldown.json'),
};

const POINTS = [1, 2, 3] as const;

/**
 * Erklärt beim ersten Erreichen eines Blocks, worum es dort geht.
 * Schließt nur über „Verstanden" — die Einführung soll gelesen werden.
 */
export function BlockIntroModal({ introKey, onClose }: { introKey: BlockIntroKey | null; onClose: () => void }) {
    const { t } = useTranslation();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    if (!introKey) return null;

    return (
        <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={[styles.card, { backgroundColor: theme.cardElevated, borderColor: theme.borderCard }]}>
                    <LottieView autoPlay loop={false} source={ANIMATIONS[introKey]} style={styles.animation} />
                    <JempText type="h2" style={styles.centerText}>{t(`block_intro.${introKey}.title` as any)}</JempText>
                    <View style={styles.points}>
                        {POINTS.map(n => (
                            <View key={n} style={styles.point}>
                                <View style={styles.bullet} />
                                <JempText type="body-sm" color={theme.textMuted} style={styles.pointText}>
                                    {t(`block_intro.${introKey}.point${n}` as any)}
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
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    card: { alignSelf: 'stretch', borderRadius: 24, borderWidth: 1, padding: 24, gap: 16, alignItems: 'center' },
    animation: { width: 96, height: 96 },
    centerText: { textAlign: 'center' },
    points: { alignSelf: 'stretch', gap: 12 },
    point: { flexDirection: 'row', gap: 10 },
    bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: GradientMid, marginTop: 7 },
    pointText: { flex: 1 },
    btn: { alignSelf: 'stretch', borderRadius: 100, overflow: 'hidden', marginTop: 4 },
    btnGradient: { height: 52, alignItems: 'center', justifyContent: 'center' },
});
