import { resolveFlagState } from '../chat-onboarding/flag-state';

describe('resolveFlagState', () => {
    it('forced → true', () => expect(resolveFlagState(undefined, 0, true)).toBe(true));
    it('loading before timeout', () => expect(resolveFlagState(undefined, 1499, false)).toBe('loading'));
    it('timeout → false', () => expect(resolveFlagState(undefined, 1500, false)).toBe(false));
    it('true / variant string → true', () => {
        expect(resolveFlagState(true, 0, false)).toBe(true);
        expect(resolveFlagState('test', 0, false)).toBe(true);
    });
    it('false / control → false', () => {
        expect(resolveFlagState(false, 0, false)).toBe(false);
        expect(resolveFlagState('control', 0, false)).toBe(false);
    });
});
