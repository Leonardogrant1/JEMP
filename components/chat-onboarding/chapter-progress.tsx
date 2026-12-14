import { JempText } from '@/components/jemp-text';
import { Colors, GRADIENT } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

// Ein frisch begonnenes Kapitel zeigt schon einen Anschnitt
const MIN_FILL = 0.08;

type Props = {
    chapter: 1 | 2 | 3 | 4;
    /** Fortschritt innerhalb des aktuellen Kapitels, 0…1. */
    fraction: number;
    title: string;
    onBack?: () => void;
    /** Schließen-X rechts (Plan-Chat). */
    onClose?: () => void;
    /** Anzahl Segmente (Default 4 = Onboarding-Kapitel; Plan-Chat: 1 über den ganzen Ablauf). */
    segments?: number;
};

export function ChapterProgress({ chapter, fraction, title, onBack, onClose, segments = 4 }: Props) {
    const { t } = useTranslation();
    const clamped = Math.min(Math.max(fraction, 0), 1);
    const chapters = Array.from({ length: segments }, (_, i) => i + 1);

    return (
        <View style={styles.root}>
            <View style={styles.header}>
                {onBack ? (
                    <TouchableOpacity
                        onPress={onBack}
                        style={styles.backButton}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={t('chat_onboarding.back')}
                    >
                        <Text style={styles.backArrow}>‹</Text>
                    </TouchableOpacity>
                ) : (
                    <View style={styles.backButton} />
                )}
                <JempText type="button" color={Colors.dark.text} style={styles.title} numberOfLines={1} accessibilityRole="header">
                    {title}
                </JempText>
                {onClose ? (
                    <TouchableOpacity
                        onPress={onClose}
                        style={styles.backButton}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={t('chat_onboarding.close')}
                    >
                        <Text style={styles.closeIcon}>✕</Text>
                    </TouchableOpacity>
                ) : (
                    <View style={styles.backButton} />
                )}
            </View>

            <View style={styles.segments}>
                {chapters.map(c => {
                    const fill = c < chapter ? 1 : c > chapter ? 0 : Math.max(clamped, MIN_FILL);
                    return (
                        <View key={c} style={styles.track}>
                            <Animated.View
                                layout={LinearTransition.duration(320)}
                                style={[styles.fill, { width: `${fill * 100}%` }]}
                            >
                                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                            </Animated.View>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        paddingHorizontal: 20,
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backButton: {
        width: 28,
        alignItems: 'center',
        justifyContent: 'center',
    },
    backArrow: {
        color: 'white',
        fontSize: 36,
        lineHeight: 36,
        marginTop: -4,
    },
    closeIcon: {
        color: 'white',
        fontSize: 22,
        lineHeight: 28,
    },
    title: {
        flex: 1,
        textAlign: 'center',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
    },
    segments: {
        flexDirection: 'row',
        gap: 6,
    },
    track: {
        flex: 1,
        height: 3,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.12)',
    },
    fill: {
        height: '100%',
        borderRadius: 2,
        overflow: 'hidden',
    },
});
