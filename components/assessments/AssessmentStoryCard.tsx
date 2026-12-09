import { JempText } from '@/components/jemp-text';
import { STORY_MUTED, StoryCardShell } from '@/components/share/StoryCardShell';
import { GradientMid } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

// Story-Karte eines Assessment-Ergebnisses: Test, Wert, Verbesserung zum
// letzten Mal (nur wenn es eine ist — Rückschritte teilt niemand).

export type AssessmentStoryCardProps = {
    title: string;
    subline: string;
    value: string;
    /** z. B. „+4 cm seit dem letzten Test" — null ohne Verbesserung */
    improvement: string | null;
};

export function AssessmentStoryCard({ title, subline, value, improvement }: AssessmentStoryCardProps) {
    return (
        <StoryCardShell>
            <View style={styles.titleBlock}>
                <JempText type="h1" color="#ffffff" numberOfLines={2}>{title}</JempText>
                {subline !== '' && <JempText type="body-sm" color={STORY_MUTED}>{subline}</JempText>}
            </View>

            <JempText type="hero" color="#ffffff" style={styles.value} numberOfLines={1} adjustsFontSizeToFit>{value}</JempText>

            {improvement && (
                <View style={styles.improvement}>
                    <Ionicons name="trending-up" size={16} color={GradientMid} />
                    <JempText type="body-sm" color={GradientMid} numberOfLines={1}>{improvement}</JempText>
                </View>
            )}
        </StoryCardShell>
    );
}

const styles = StyleSheet.create({
    titleBlock: { gap: 4 },
    value: { fontVariant: ['tabular-nums'] },
    improvement: {
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6,
        height: 32, borderRadius: 16, paddingHorizontal: 12, backgroundColor: `${GradientMid}26`,
    },
});
