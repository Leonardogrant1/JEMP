import { cmToFtIn, formatHeight, formatWeight, ftInToCm, kgToLb, lbToKg } from '@/lib/body-units';

describe('body-units (BodyStep + chat)', () => {
    it('converts height both ways', () => {
        expect(cmToFtIn(178)).toEqual({ ft: 5, inch: 10 });
        expect(ftInToCm(5, 10)).toBe(178);
        expect(cmToFtIn(ftInToCm(6, 2))).toEqual({ ft: 6, inch: 2 });
    });

    it('converts weight both ways', () => {
        expect(kgToLb(82)).toBe(181);
        expect(lbToKg(181)).toBe(82);
    });

    it('formats like the wheel labels', () => {
        expect(formatHeight(178, 'metric')).toBe('178 cm');
        expect(formatHeight(178, 'imperial')).toBe('5 ft 10 in');
        expect(formatWeight(82, 'metric')).toBe('82 kg');
        expect(formatWeight(82, 'imperial')).toBe('181 lb');
    });
});
