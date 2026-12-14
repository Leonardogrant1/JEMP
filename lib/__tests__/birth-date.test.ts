import {
    ageOn, birthDateError, birthPartsFromIso, DEFAULT_BIRTH_PARTS, isAtLeast13, isValidDate, toIsoDate,
} from '@/lib/birth-date';

describe('birth-date helpers (BirthdayStep + chat)', () => {
    const now = new Date(2026, 11, 14);

    it('validates real calendar days', () => {
        expect(isValidDate(29, 2, 2004)).toBe(true);
        expect(isValidDate(29, 2, 2005)).toBe(false);
        expect(isValidDate(31, 4, 2000)).toBe(false);
    });

    it('min age 13 on the reference date', () => {
        expect(isAtLeast13(14, 12, 2013, now)).toBe(true);
        expect(isAtLeast13(15, 12, 2013, now)).toBe(false);
        expect(birthDateError({ day: 15, month: 12, year: 2013 }, now)).toBe('too_young');
        expect(birthDateError({ day: 30, month: 2, year: 2000 }, now)).toBe('invalid');
        expect(birthDateError({ day: 15, month: 6, year: 2000 }, now)).toBeNull();
    });

    it('ISO round trip and defaults 15/6/2000', () => {
        expect(toIsoDate({ day: 5, month: 3, year: 1999 })).toBe('1999-03-05');
        expect(birthPartsFromIso('1999-03-05')).toEqual({ day: 5, month: 3, year: 1999 });
        expect(birthPartsFromIso(null)).toEqual(DEFAULT_BIRTH_PARTS);
    });

    it('age counts the birthday of the current year', () => {
        expect(ageOn({ day: 15, month: 6, year: 2000 }, now)).toBe(26);
        expect(ageOn({ day: 15, month: 12, year: 2000 }, now)).toBe(25);
        expect(ageOn({ day: 14, month: 12, year: 2000 }, now)).toBe(26);
    });
});
