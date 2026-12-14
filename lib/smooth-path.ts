// Glatte Linie durch alle Punkte (monotone kubische Interpolation, wie d3 curveMonotoneX):
// keine Knicke an den Datenpunkten und kein Überschwingen über die echten Werte
// (ein Score bleibt optisch in 0–100, ein Plateau bleibt flach).

export type ChartPoint = { x: number; y: number };

function sign(v: number): number {
    return v < 0 ? -1 : 1;
}

/** Tangente an einem inneren Punkt aus den beiden Nachbar-Steigungen. */
function innerSlope(p0: ChartPoint, p1: ChartPoint, p2: ChartPoint): number {
    const h0 = p1.x - p0.x;
    const h1 = p2.x - p1.x;
    const s0 = h0 ? (p1.y - p0.y) / h0 : 0;
    const s1 = h1 ? (p2.y - p1.y) / h1 : 0;
    const p = (s0 * h1 + s1 * h0) / (h0 + h1 || 1);
    return (sign(s0) + sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
}

/** Tangente am Rand aus der Nachbar-Tangente. */
function edgeSlope(a: ChartPoint, b: ChartPoint, t: number): number {
    const h = b.x - a.x;
    return h ? (3 * (b.y - a.y) / h - t) / 2 : t;
}

/**
 * Viele Tagespunkte (Level-Snapshots) zu höchstens maxPoints Abschnitten mitteln.
 * Sonst ist ein Level-Sprung nur 1/90 der Breite breit und jede Kurve wirkt wie
 * eine Stufe. Erster und letzter Punkt bleiben exakt (Chart-Ende = angezeigte Zahl).
 */
export function bucketPoints(pts: ChartPoint[], maxPoints: number): ChartPoint[] {
    if (pts.length <= maxPoints || maxPoints < 3) return pts;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const inner = maxPoints - 2;
    const span = last.x - first.x;
    const out: ChartPoint[] = [first];
    for (let b = 0; b < inner; b++) {
        const lo = first.x + (span * b) / inner;
        const hi = first.x + (span * (b + 1)) / inner;
        const group = pts.filter((p) => p.x >= lo && (b === inner - 1 ? p.x <= hi : p.x < hi));
        if (group.length === 0) continue;
        out.push({
            x: (lo + hi) / 2,
            y: group.reduce((sum, p) => sum + p.y, 0) / group.length,
        });
    }
    out.push(last);
    return out;
}

export function smoothLinePath(input: ChartPoint[], maxPoints = Infinity): string {
    const pts = bucketPoints(input, maxPoints);
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

    const m = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? 0 : innerSlope(pts[i - 1], p, pts[i + 1])));
    m[0] = edgeSlope(pts[0], pts[1], m[1]);
    m[pts.length - 1] = edgeSlope(pts[pts.length - 2], pts[pts.length - 1], m[pts.length - 2]);

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = (b.x - a.x) / 3;
        d += ` C ${a.x + dx} ${a.y + dx * m[i - 1]}, ${b.x - dx} ${b.y - dx * m[i]}, ${b.x} ${b.y}`;
    }
    return d;
}
