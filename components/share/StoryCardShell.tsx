import Logo from '@/assets/icons/logo.svg';
import { JempText } from '@/components/jemp-text';
import { GRADIENT } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

// Gemeinsame Hülle aller Story-Karten (Workout, Assessment): dunkle Karte mit
// Verlaufs-Kante und JEMP-Logo. Die Ecken bleiben transparent — wichtig, wenn
// die Karte auf einem Foto liegt.

export const STORY_CARD_WIDTH = 312;
export const STORY_MUTED = 'rgba(255,255,255,0.6)';

export function StoryCardShell({ children }: { children: ReactNode }) {
    return (
        <View style={styles.capture}>
            <View style={styles.card}>
                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.accent} />
                <View style={styles.brand}>
                    <Logo width={20} height={22} />
                    <JempText type="h2" color="#ffffff" style={styles.wordmark}>JEMP</JempText>
                </View>
                {children}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    capture: { width: STORY_CARD_WIDTH, backgroundColor: 'transparent' },
    card: {
        borderRadius: 28, overflow: 'hidden', backgroundColor: 'rgba(11,13,18,0.92)',
        paddingHorizontal: 22, paddingTop: 24, paddingBottom: 22, gap: 18,
    },
    accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wordmark: { letterSpacing: 1.5 },
});
