import { frameCropDrawParams, initialSquare, moveSquare, resizeSquare, MIN_SQUARE_SIZE } from '../crop-frame';

describe('frameCropDrawParams', () => {
    it('passes a clean in-bounds crop through (rounded)', () => {
        expect(frameCropDrawParams({ x: 100.4, y: 50.6, width: 400.2, height: 400.2 }, 1920, 1080))
            .toEqual({ sx: 100, sy: 51, sWidth: 400, sHeight: 400, dSize: 1024 });
    });

    it('clamps negative origins from subpixel drag', () => {
        expect(frameCropDrawParams({ x: -2, y: -1, width: 500, height: 500 }, 1920, 1080))
            .toEqual({ sx: 0, sy: 0, sWidth: 500, sHeight: 500, dSize: 1024 });
    });

    it('clamps overshooting regions to the video bounds', () => {
        expect(frameCropDrawParams({ x: 1800, y: 900, width: 500, height: 500 }, 1920, 1080))
            .toEqual({ sx: 1800, sy: 900, sWidth: 120, sHeight: 180, dSize: 1024 });
    });

    it('never produces zero-size regions', () => {
        const p = frameCropDrawParams({ x: 1919, y: 1079, width: 0, height: 0 }, 1920, 1080);
        expect(p.sWidth).toBeGreaterThanOrEqual(1);
        expect(p.sHeight).toBeGreaterThanOrEqual(1);
    });

    it('honors a custom output size', () => {
        expect(frameCropDrawParams({ x: 0, y: 0, width: 100, height: 100 }, 200, 200, 512).dSize).toBe(512);
    });
});

describe('square selection (portrait frame 1080x1920)', () => {
    const W = 1080, H = 1920;

    it('starts with the largest centered square', () => {
        expect(initialSquare(W, H)).toEqual({ x: 0, y: 420, size: 1080 });
        expect(initialSquare(1920, 1080)).toEqual({ x: 420, y: 0, size: 1080 });
    });

    it('moves freely inside the frame', () => {
        expect(moveSquare({ x: 100, y: 400, size: 500 }, 50, -100, W, H)).toEqual({ x: 150, y: 300, size: 500 });
    });

    it('stops at the frame edges when moved', () => {
        expect(moveSquare({ x: 100, y: 400, size: 500 }, 9999, 9999, W, H)).toEqual({ x: 580, y: 1420, size: 500 });
        expect(moveSquare({ x: 100, y: 400, size: 500 }, -9999, -9999, W, H)).toEqual({ x: 0, y: 0, size: 500 });
    });

    it('shrinks from a corner while the opposite corner stays put', () => {
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'se', -200, -200, W, H)).toEqual({ x: 100, y: 400, size: 400 });
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'nw', 200, 200, W, H)).toEqual({ x: 300, y: 600, size: 400 });
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'ne', -200, 200, W, H)).toEqual({ x: 100, y: 600, size: 400 });
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'sw', 200, -200, W, H)).toEqual({ x: 300, y: 400, size: 400 });
    });

    it('grows only as far as the frame allows', () => {
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'se', 9999, 9999, W, H)).toEqual({ x: 100, y: 400, size: 980 });
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'nw', -9999, -9999, W, H)).toEqual({ x: 0, y: 300, size: 700 });
    });

    it('never shrinks below the minimum size', () => {
        expect(resizeSquare({ x: 100, y: 400, size: 600 }, 'se', -9999, -9999, W, H).size).toBe(MIN_SQUARE_SIZE);
    });

    it('stays square whatever the drag direction', () => {
        const sq = resizeSquare({ x: 100, y: 400, size: 600 }, 'se', -300, 0, W, H);
        expect(sq).toEqual({ x: 100, y: 400, size: 450 });
    });
});
