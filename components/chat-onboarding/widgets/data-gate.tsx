import { JempText } from '@/components/jemp-text';
import { Skeleton } from '@/components/ui/skeleton';
import { Colors } from '@/constants/theme';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
    ready: boolean;
    error?: boolean;
    onRetry?: () => void;
    children: ReactNode;
};

// Antwort-Dock erst zeigen, wenn die nötigen Daten da sind — sonst Skeleton
// bzw. Retry. Antworten sind dadurch nie mit halb geladenen Listen möglich.
export function DataGate({ ready, error = false, onRetry, children }: Props) {
    const { t } = useTranslation();
    if (error) {
        return (
            <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
                <JempText type="body-sm" color={Colors.dark.textMuted}>{t('chat_onboarding.load_error')}</JempText>
            </Pressable>
        );
    }
    if (!ready) {
        return (
            <View style={styles.skeleton}>
                <Skeleton width="100%" height={52} borderRadius={16} />
                <Skeleton width="100%" height={52} borderRadius={16} />
            </View>
        );
    }
    return <>{children}</>;
}

const styles = StyleSheet.create({
    retry: {
        alignItems: 'center',
        paddingVertical: 16,
        borderRadius: 16,
        backgroundColor: Colors.dark.surface,
    },
    skeleton: { gap: 8 },
});
