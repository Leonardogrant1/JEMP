// Session-/Plan-Titel und feste Beschreibungen kommen vom Worker immer auf Deutsch
// (session-title.ts, build-simple-sessions.ts, build-speed-session.ts, prepare-v2.ts) — der
// Worker kennt die App-Sprache nicht. Hier werden sie für die englische App
// übersetzt; unbekannte Texte (alte LLM-Namen) bleiben, wie sie sind. Pure.
// Neue Titel im Worker → hier ergänzen.

// Titel bis 12.12.: „Beintag" versprach reine Beine, obwohl jede Session
// Ganzkörper ist. Bestehende Pläne (4 Wochen) zeigen sofort die Schwerpunkt-Titel.
const LEGACY_TITLES: Record<string, string> = {
    'Beintag — Hüftzug': 'Schwerpunkt Beine',
    'Beintag — Kniebeuge': 'Schwerpunkt Beine',
    'Beintag': 'Schwerpunkt Beine',
    'Oberkörper — Zug': 'Schwerpunkt Oberkörper',
    'Oberkörper — Drücken': 'Schwerpunkt Oberkörper',
    'Oberkörper-Tag': 'Schwerpunkt Oberkörper',
    'Explosiv-Tag — Unterkörper': 'Schwerpunkt Power',
    'Explosiv-Tag — Oberkörper': 'Schwerpunkt Power',
    'Explosiv-Tag — Ganzkörper': 'Schwerpunkt Power',
    // Power-Block (16.12.): Sprünge und ballistische Übungen, der Worker schreibt noch „Sprungkraft"
    'Schwerpunkt Sprungkraft': 'Schwerpunkt Power',
    'Kraft-Tag — alles schwer': 'Schwerpunkt Ganzkörper',
};

const PARTS_EN: Record<string, string> = {
    'Schwerpunkt Beine': 'Leg Focus',
    'Schwerpunkt Oberkörper': 'Upper Body Focus',
    'Schwerpunkt Power': 'Power Focus',
    'Schwerpunkt Ganzkörper': 'Full Body Focus',
    'Lockerer Tag': 'Easy Day',
    'Explosiv-Tag': 'Explosive Day',
    'Kraft-Tag': 'Strength Day',
    'alles schwer': 'All Heavy',
    'Beintag': 'Leg Day',
    'Oberkörper': 'Upper Body',
    'Unterkörper': 'Lower Body',
    'Ganzkörper': 'Full Body',
    'Oberkörper-Tag': 'Upper Body Day',
    'Kniebeuge': 'Squat',
    'Hüftzug': 'Hinge',
    'Zug': 'Pull',
    'Drücken': 'Push',
    'Mobility-Einheit': 'Mobility Session',
    'Sprint-Einheit': 'Sprint Session',
    'Conditioning': 'Conditioning',
    'Basis': 'Base',
    'Rounds': 'Rounds',
    'Intervalle': 'Intervals',
    // Plan-Name (prepare-v2.ts)
    'Athletik-Woche': 'Athletic Week',
};

// Bausteine der Unterzeile (session-title.ts im Worker): „Sprünge · Hüftzug schwer · Drücken + Ziehen"
const BUILDING_BLOCKS_EN: Record<string, string> = {
    'Sprünge': 'Jumps',
    'Kniebeuge': 'Squat',
    'Hüftzug': 'Hinge',
    'Drücken': 'Push',
    'Ziehen': 'Pull',
    'Beine': 'Legs',
    'Oberkörper': 'Upper Body',
    'Rumpf': 'Core',
    'Kondition': 'Conditioning',
};

function translateBuildingBlock(part: string): string | undefined {
    const heavy = part.endsWith(' schwer');
    const names = (heavy ? part.slice(0, -' schwer'.length) : part).split(' + ').map(n => BUILDING_BLOCKS_EN[n]);
    if (!names.every(Boolean)) return undefined;
    return (heavy ? 'Heavy ' : '') + names.join(' + ');
}

const DESCRIPTIONS_EN: Record<string, string> = {
    'Spielvorbereitung: kurz und locker, damit du morgen frisch bist.':
        "Match prep: short and easy so you're fresh tomorrow.",
    'Beweglichkeit und Regeneration — ruhiger Reiz am Ruhetag.':
        'Mobility and recovery — a light stimulus on your rest day.',
    'Antritt, Richtungswechsel und Laufmechanik — draußen, ohne Equipment.':
        'Acceleration, change of direction and running mechanics — outdoors, no equipment.',
    'Lockere Dauerarbeit für die aerobe Basis — du solltest dich nebenbei unterhalten können.':
        'Easy steady work for your aerobic base — you should be able to hold a conversation.',
    'Lockere Dauerarbeit für die aerobe Basis — bewusst kürzer als dein Zeitfenster: mehr Umfang bringt heute nichts, er würde nur ermüden.':
        'Easy steady work for your aerobic base — deliberately shorter than your time slot: more volume adds nothing today, it would only tire you.',
    'Rundenformat wie im Wettkampf — 3 Minuten Arbeit, 1 Minute Pause. Teile dir die Runde ein.':
        'Round format like in competition — 3 minutes of work, 1 minute of rest. Pace your round.',
    'Intervall-Arbeit für die Ausdauer-Basis — Format vor Übung.':
        'Interval work for your endurance base — format over exercise.',
};

const isGerman = (language: string) => language.toLowerCase().startsWith('de');

/** „Beintag — Hüftzug" → „Leg Day — Hinge"; nur wenn JEDER Teil bekannt ist. */
export function localizeSessionName(rawName: string, language: string): string {
    const name = LEGACY_TITLES[rawName] ?? rawName;
    if (isGerman(language)) return name;
    const parts = name.split(' — ');
    const translated = parts.map(p => PARTS_EN[p]);
    return translated.every(Boolean) ? translated.join(' — ') : name;
}

/** Feste Worker-Beschreibungen und die Bausteine-Zeile übersetzen; freie Texte bleiben. */
export function localizeSessionDescription(description: string, language: string): string {
    if (isGerman(language)) return description;
    if (DESCRIPTIONS_EN[description]) return DESCRIPTIONS_EN[description];
    // Zeile 1 = Bausteine, weitere Zeilen (Verletzungs-Hinweis) bleiben
    const [first, ...rest] = description.split('\n');
    const parts = first.split(' · ').map(translateBuildingBlock);
    if (!parts.every(Boolean)) return description;
    return [parts.join(' · '), ...rest].join('\n');
}
