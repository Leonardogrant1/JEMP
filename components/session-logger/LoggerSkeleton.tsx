import { Skeleton } from '@/components/ui/skeleton';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { StyleSheet, View } from 'react-native';

// Übungen pro Block — wie eine typische Einheit: Warm-up, Hauptblock, Ergänzung
const BLOCKS = [3, 4, 2];

/** Layout-treuer Platzhalter des Session-Loggers: Kopf, Kennzahlen, Blöcke mit Übungszeilen. */
export function LoggerSkeleton() {
    const colorScheme = useColorScheme();
    const theme = Colors[(colorScheme ?? 'dark') as 'light' | 'dark'];

    return (
        <View>
            <View style={styles.head}>
                <View style={styles.topRow}>
                    <Skeleton width={40} height={40} borderRadius={20} />
                    <Skeleton width="45%" height={22} style={styles.name} />
                    <Skeleton width={92} height={40} borderRadius={20} />
                </View>
                <View style={[styles.stats, { borderBottomColor: theme.borderDivider }]}>
                    {[0, 1, 2].map(i => (
                        <View key={i} style={styles.stat}>
                            <Skeleton width={48} height={12} />
                            <Skeleton width={72} height={22} />
                        </View>
                    ))}
                </View>
            </View>

            <View style={styles.content}>
                {BLOCKS.map((rows, block) => (
                    <View key={block} style={styles.block}>
                        <Skeleton width={3} height={32 + rows * 72} borderRadius={2} />
                        <View style={styles.body}>
                            <View style={styles.blockHeader}>
                                <Skeleton width={110} height={14} />
                                <Skeleton width={26} height={12} />
                            </View>
                            {Array.from({ length: rows }, (_, row) => (
                                <View key={row} style={styles.row}>
                                    <Skeleton width={24} height={24} borderRadius={12} />
                                    <Skeleton width={52} height={52} borderRadius={26} />
                                    <View style={styles.info}>
                                        <Skeleton width={row % 2 === 0 ? '70%' : '55%'} height={16} />
                                        <Skeleton width="35%" height={12} />
                                    </View>
                                </View>
                            ))}
                        </View>
                    </View>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    head: { paddingHorizontal: 20, paddingTop: 8 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    name: { marginRight: 'auto' },
    stats: { flexDirection: 'row', paddingTop: 16, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
    stat: { flex: 1, gap: 6 },
    content: { paddingHorizontal: 20, paddingTop: 20, gap: 28 },
    block: { flexDirection: 'row', gap: 12 },
    body: { flex: 1, gap: 4 },
    blockHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 28 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 2 },
    info: { flex: 1, gap: 6 },
});
