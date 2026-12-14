import { JempText } from '@/components/jemp-text';
import { isListedSport } from '@/constants/athletic-groups';
import { Colors, Cyan, GRADIENT } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useCurrentUser } from '@/providers/current-user-provider';
import { supabase } from '@/services/supabase/client';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


// Kraftsport (strength) bewusst NICHT wählbar — deren Sport IST das Krafttraining,
// JEMPs "Athletik um den Sport herum"-Modell greift dort nicht. DB-Rows bleiben
// für Bestandsprofile erhalten.
const GROUP_TITLE_KEYS: Record<string, string> = {
    combat_sports: 'sport_group.martial_arts',
    team_sports: 'sport_group.team',
    athletics: 'sport_group.athletics',
    endurance: 'sport_group.endurance',
    racket_sports: 'sport_group.racket',
    other: 'sport_group.other',
};

const GROUP_ORDER = ['combat_sports', 'team_sports', 'athletics', 'endurance', 'racket_sports', 'other'];

type Sport = { id: string; slug: string; group_name: string; name_i18n: Record<string, string> | null };

export default function SportScreen() {
    const { t, i18n } = useTranslation();
    const insets = useSafeAreaInsets();
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];
    const router = useRouter();
    const { profile, refreshProfile } = useCurrentUser();
    const userId = profile!.id;
    const currentSportId = profile?.sport_id ?? null;

    const [sports, setSports] = useState<Sport[]>([]);
    // Auswahl abgeleitet aus dem Profil, optimistisch überschrieben beim Tap
    const [overrideSlug, setOverrideSlug] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const selectedSlug = overrideSlug
        ?? (currentSportId ? sports.find(s => s.id === currentSportId)?.slug ?? null : null);

    useEffect(() => {
        supabase
            .from('sports')
            .select('id, slug, group_name, name_i18n')
            .then(({ data }) => {
                // Ohne is_group_fallback-Filter: läuft auch vor der Migration
                if (data) setSports((data as Sport[]).filter(s => isListedSport(s.slug)));
            });
    }, []);

    async function handleSelect(sport: Sport) {
        setOverrideSlug(sport.slug);
        setSaving(true);
        await supabase.from('user_profiles').update({ sport_id: sport.id }).eq('id', userId);
        setSaving(false);
        refreshProfile();
        router.back();
    }

    const groups = GROUP_ORDER
        .map(groupName => ({
            groupName,
            titleKey: GROUP_TITLE_KEYS[groupName],
            sports: sports.filter(s => s.group_name === groupName),
        }))
        .filter(g => g.sports.length > 0);

    return (
        <View style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <Ionicons name="close" size={24} color={theme.text} />
                </Pressable>
                <View style={styles.headerRight} />
                {saving
                    ? <ActivityIndicator color={Cyan[500]} size="small" />
                    : <View style={styles.headerRight} />
                }
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <JempText type="h1" color={theme.text} style={styles.bodyTitle}>{t('ui.sport')}</JempText>
                <JempText type="caption" color={theme.textMuted} style={styles.subtitle}>
                    {t('plan.sport_sheet_subtitle')}
                </JempText>

                {groups.map((group) => (
                    <View key={group.groupName} style={styles.group}>
                        <JempText type="caption" color={theme.textSubtle} style={styles.groupTitle}>
                            {t(group.titleKey as any).toUpperCase()}
                        </JempText>
                        <View style={styles.grid}>
                            {group.sports.map((sport) => {
                                const active = selectedSlug === sport.slug;
                                const label = sport.name_i18n?.[i18n.language] ?? sport.slug;
                                if (active) {
                                    return (
                                        <LinearGradient
                                            key={sport.slug}
                                            colors={GRADIENT}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.chipGradientBorder}
                                        >
                                            <View style={[styles.chipInner, { backgroundColor: theme.surface }]}>
                                                <JempText type="caption" color={Cyan[400]} style={styles.chipText}>
                                                    {label}
                                                </JempText>
                                            </View>
                                        </LinearGradient>
                                    );
                                }
                                return (
                                    <TouchableOpacity
                                        key={sport.slug}
                                        style={[styles.chip, { backgroundColor: theme.surface }]}
                                        onPress={() => handleSelect(sport)}
                                        activeOpacity={0.7}
                                        disabled={saving}
                                    >
                                        <JempText type="caption" color={theme.textMuted} style={styles.chipText}>
                                            {label}
                                        </JempText>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    headerRight: { width: 24 },
    content: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
    bodyTitle: { marginBottom: 6 },
    subtitle: {
        lineHeight: 20,
        marginBottom: 28,
    },
    group: { marginBottom: 24 },
    groupTitle: {
        letterSpacing: 1,
        fontSize: 11,
        marginBottom: 10,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

    // Inactive chip
    chip: {
        borderRadius: 20,
        paddingVertical: 9,
        paddingHorizontal: 16,
    },

    // Active chip — gradient border via LinearGradient wrapper
    chipGradientBorder: {
        borderRadius: 20,
        padding: 1.5,
    },
    chipInner: {
        borderRadius: 18.5,
        paddingVertical: 7.5,
        paddingHorizontal: 14.5,
    },

    chipText: { fontSize: 14, fontWeight: '500' },
});
