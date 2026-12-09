import { JempText } from '@/components/jemp-text';
import { STORY_MUTED, StoryCardShell } from '@/components/share/StoryCardShell';
import { GradientMid } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

// Story-Karte einer Session: Kennzahlen und, wenn vorhanden, neue Bestwerte.

export type StoryStat = { label: string; value: string };
export type StoryAchievement = { name: string; value: string; label: string };

export type ShareStoryCardProps = {
    title: string;
    subline: string;
    minutes: string;
    minutesLabel: string;
    stats: StoryStat[];
    achievements: StoryAchievement[];
};

export function ShareStoryCard({ title, subline, minutes, minutesLabel, stats, achievements }: ShareStoryCardProps) {
    return (
        <StoryCardShell>
            <View style={styles.titleBlock}>
                <JempText type="h1" color="#ffffff" numberOfLines={2}>{title}</JempText>
                {subline !== '' && <JempText type="body-sm" color={STORY_MUTED}>{subline}</JempText>}
            </View>

            <View style={styles.hero}>
                <JempText type="hero" color="#ffffff" style={styles.tabular}>{minutes}</JempText>
                <JempText type="body-l" color={STORY_MUTED}>{minutesLabel}</JempText>
            </View>

            <View style={styles.stats}>
                {stats.map(s => (
                    <View key={s.label} style={styles.stat}>
                        <JempText type="h2" color="#ffffff" style={styles.tabular} numberOfLines={1}>{s.value}</JempText>
                        <JempText type="caption" color={STORY_MUTED} numberOfLines={1}>{s.label}</JempText>
                    </View>
                ))}
            </View>

            {achievements.length > 0 && (
                <View style={styles.achievements}>
                    {achievements.map((a, i) => (
                        <View key={`${a.name}-${i}`} style={styles.achievement}>
                            <View style={styles.trophy}>
                                <Ionicons name="trophy" size={14} color={GradientMid} />
                            </View>
                            <View style={styles.achievementText}>
                                <JempText type="body-sm" color="#ffffff" numberOfLines={1}>{a.name}</JempText>
                                <JempText type="caption" color={GradientMid} numberOfLines={1}>{a.label}</JempText>
                            </View>
                            <JempText type="body-l" color="#ffffff" style={styles.tabular}>{a.value}</JempText>
                        </View>
                    ))}
                </View>
            )}
        </StoryCardShell>
    );
}

const styles = StyleSheet.create({
    titleBlock: { gap: 4 },
    hero: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    tabular: { fontVariant: ['tabular-nums'] },
    stats: { flexDirection: 'row', gap: 12 },
    stat: { flex: 1, gap: 2 },
    achievements: {
        gap: 10, paddingTop: 16,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.15)',
    },
    achievement: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    trophy: {
        width: 28, height: 28, borderRadius: 14,
        alignItems: 'center', justifyContent: 'center', backgroundColor: `${GradientMid}33`,
    },
    achievementText: { flex: 1 },
});
