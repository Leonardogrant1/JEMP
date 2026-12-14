import Logo from '@/assets/icons/logo.svg';
import { JempText } from '@/components/jemp-text';
import { Colors, GRADIENT } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

const AVATAR_SIZE = 32;

type Props = {
    from: 'coach' | 'user';
    text: string;
    /** Nur bei der ersten Blase einer Coach-Folge — Folgeblasen rücken ein. */
    showAvatar?: boolean;
};

export function CoachAvatar() {
    const { t } = useTranslation();
    return (
        <View style={styles.avatar} accessibilityLabel={t('chat_onboarding.coach_avatar')} accessibilityRole="image">
            <Logo width={18} height={18} />
        </View>
    );
}

export function ChatBubble({ from, text, showAvatar = true }: Props) {
    if (from === 'user') {
        return (
            <Animated.View entering={FadeInDown.duration(280)} style={[styles.row, styles.rowUser]}>
                <LinearGradient
                    colors={GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.bubble, styles.bubbleUser]}
                >
                    <JempText type="body-l" color="#fff">{text}</JempText>
                </LinearGradient>
            </Animated.View>
        );
    }

    return (
        <Animated.View entering={FadeInDown.duration(320)} style={styles.row}>
            {showAvatar ? <CoachAvatar /> : <View style={styles.avatarSpacer} />}
            <View style={[styles.bubble, styles.bubbleCoach]}>
                <JempText type="body-l" color={Colors.dark.text}>{text}</JempText>
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
        paddingRight: 48,
    },
    rowUser: {
        justifyContent: 'flex-end',
        paddingRight: 0,
        paddingLeft: 64,
    },
    avatar: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: AVATAR_SIZE / 2,
        backgroundColor: Colors.dark.surface,
        borderWidth: 1,
        borderColor: Colors.dark.borderDivider,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarSpacer: {
        width: AVATAR_SIZE,
    },
    bubble: {
        paddingVertical: 11,
        paddingHorizontal: 15,
        borderRadius: 20,
        flexShrink: 1,
    },
    bubbleCoach: {
        backgroundColor: Colors.dark.surface,
        borderBottomLeftRadius: 6,
    },
    bubbleUser: {
        borderBottomRightRadius: 6,
    },
});
