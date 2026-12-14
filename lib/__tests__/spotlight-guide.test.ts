import {
    bubbleFits, bubblePlacement, dimRects, guideEligible, spotlightHole,
} from '@/lib/spotlight-guide';

const win = { width: 400, height: 800 };

describe('spotlight guide', () => {
    it('guideEligible needs unseen, ready, focused and a confirmed audience', () => {
        const ok = { seen: false, ready: true, focused: true, audience: true };
        expect(guideEligible(ok)).toBe(true);
        expect(guideEligible({ ...ok, seen: true })).toBe(false);
        expect(guideEligible({ ...ok, ready: false })).toBe(false);
        expect(guideEligible({ ...ok, focused: false })).toBe(false);
        expect(guideEligible({ ...ok, audience: null })).toBe(false);
        expect(guideEligible({ ...ok, audience: false })).toBe(false);
    });

    it('spotlightHole pads and clamps to the window', () => {
        expect(spotlightHole({ x: 20, y: 100, width: 360, height: 50 }, win)).toEqual({ x: 12, y: 92, width: 376, height: 66 });
        expect(spotlightHole({ x: 0, y: 0, width: 400, height: 40 }, win)).toEqual({ x: 0, y: 0, width: 400, height: 48 });
    });

    it('dimRects cover everything except the hole', () => {
        const hole = { x: 12, y: 92, width: 376, height: 66 };
        const dimmed = dimRects(hole, win).reduce((sum, r) => sum + r.width * r.height, 0);
        expect(dimmed + hole.width * hole.height).toBe(win.width * win.height);
    });

    it('bubble goes below targets in the upper half, above in the lower half', () => {
        expect(bubblePlacement({ x: 0, y: 100, width: 400, height: 60 }, 800)).toBe('below');
        expect(bubblePlacement({ x: 0, y: 600, width: 400, height: 60 }, 800)).toBe('above');
    });

    it('bubbleFits is false for targets that fill most of the screen', () => {
        expect(bubbleFits({ x: 0, y: 100, width: 400, height: 60 }, 800)).toBe(true);
        expect(bubbleFits({ x: 0, y: 150, width: 400, height: 520 }, 800)).toBe(false);
    });
});
