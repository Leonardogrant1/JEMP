import { JempText } from '@/components/jemp-text';
import { View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { NoCapture } from '../no-capture';

// Maskierung haengt daran, dass der Wrapper-View die native Hierarchie
// erreicht: Androids View-Flattening darf ihn nicht wegoptimieren
// (collapsable=false, wie die SDK-eigene PostHogMaskView), und das
// accessibilityLabel "ph-no-capture" ist das Signal ans native Replay-SDK.
describe('NoCapture', () => {
    it('setzt Masking-Label und verhindert Android-View-Flattening', () => {
        let tree!: renderer.ReactTestRenderer;
        act(() => {
            tree = renderer.create(<NoCapture testID="wrap" />);
        });
        const view = tree.root.findByType(View);
        expect(view.props.accessibilityLabel).toBe('ph-no-capture');
        expect(view.props.importantForAccessibility).toBe('no');
        expect(view.props.collapsable).toBe(false);
    });

    it('rendert seine Kinder', () => {
        let tree!: renderer.ReactTestRenderer;
        act(() => {
            tree = renderer.create(
                <NoCapture>
                    <JempText type="body-sm">geheim</JempText>
                </NoCapture>,
            );
        });
        expect(JSON.stringify(tree.toJSON())).toContain('geheim');
    });
});
