import { DayPicker } from '@/components/chat-onboarding/widgets/day-picker';
import { JempDialog } from '@/components/ui/jemp-dialog';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TouchableOpacity } from 'react-native';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(), notificationAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Warning: 'warning' },
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('lottie-react-native', () => 'LottieView');
jest.mock('@/components/jemp-text', () => ({ JempText: 'JempText' }));
jest.mock('@/components/plan-generation/WeekLoadSummary', () => ({ LOAD_COLORS: { high: '#f97316' } }));
jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: () => 'dark' }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: 'AnimatedView' }, FadeIn: { duration: () => undefined } }));

/** Tippt wie das Gerät: ein für RN deaktivierter Button reagiert nicht. */
function tapDay(root: ReactTestRenderer, day: number) {
    const button = root.root.findAllByType(TouchableOpacity)[day - 1];
    const { disabled, accessibilityState, onPress } = button.props;
    if (disabled ?? button.props['aria-disabled'] ?? accessibilityState?.disabled) return;
    act(() => onPress());
}

describe('DayPicker: gesperrter Tag', () => {
    it('Antippen öffnet die Erklärung und wählt den Tag nicht', () => {
        const onChange = jest.fn();
        let root!: ReactTestRenderer;
        act(() => {
            root = create(
                <DayPicker
                    value={[1]} onChange={onChange} onConfirm={jest.fn()} locked={[6]}
                    lockedInfo={(d) => ({ title: `Titel ${d}`, message: 'Warum' })}
                />,
            );
        });
        expect(root.root.findAllByType(JempDialog)).toHaveLength(0);
        tapDay(root, 6);
        expect(root.root.findByType(JempDialog).props).toMatchObject({ visible: true, title: 'Titel onboarding.workout_prefs_day_sat', message: 'Warum' });
        expect(onChange).not.toHaveBeenCalled();
        act(() => root.root.findByType(JempDialog).props.onDismiss());
        expect(root.root.findAllByType(JempDialog)).toHaveLength(0);
        tapDay(root, 3);
        expect(onChange).toHaveBeenCalledWith([1, 3]);
    });
});
