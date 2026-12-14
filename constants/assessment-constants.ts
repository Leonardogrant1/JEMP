export const UNIT_LABELS: Record<string, { en: string; de: string }> = {
    kg: { en: 'kg', de: 'kg' },
    count: { en: 'reps', de: 'Wdh.' },
    s: { en: 'seconds', de: 'Sekunden' },
    cm: { en: 'cm', de: 'cm' },
    m: { en: 'm', de: 'm' },
};

// Tape measure upper bound per assessment slug, in cm.
// Generously above elite level (norm mean + ~5 std) so nobody hits the end.
export const TAPE_MAX_CM: Record<string, number> = {
    knee_to_wall: 30,
    vertical_jump: 150,
    box_jump: 200,
    broad_jump: 400,
    mb_chest_throw: 1200,
    mb_rotational_throw: 1400,
    mb_overhead_throw: 1500,
};
export const TAPE_DEFAULT_MAX_CM = 400;
