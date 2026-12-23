/* eslint-disable @next/next/no-img-element -- Mockup-Bilder sind klein und skalieren mit dem Rahmen */
import type { CSSProperties, ReactNode } from "react";

// Nachbau der App-Screens (Dark Mode) für die Website. Maße in App-Punkten eines
// 390 pt breiten iPhones; u() rechnet sie in cqw um, damit der Screen mit jeder
// Rahmenbreite skaliert. Quelle: constants/theme.ts + Today/Session-Komponenten der App.
const u = (pt: number) => `${(pt / 3.9).toFixed(3)}cqw`;

const C = {
  bg: "#000000",
  surface: "#141414",
  muted: "#bfbfbf",
  subtle: "#8c8c8c",
  divider: "#262626",
  mid: "#3D9ECB",
  gradient: "linear-gradient(90deg, #14b8a6, #3b82f6)",
};

const gradientText: CSSProperties = {
  backgroundImage: C.gradient,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};

// --- Icons (an Ionicons angelehnt) ---------------------------------------------
type IconProps = { size: number; color: string; fill?: boolean };
const stroke = (color: string) => ({ fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

function Icon({ name, size, color, fill }: IconProps & { name: string }) {
  const s = stroke(color);
  const paths: Record<string, ReactNode> = {
    time: (
      <>
        <circle cx="12" cy="12" r="9" {...s} />
        <path d="M12 7v5l3 2" {...s} />
      </>
    ),
    barbell: <path d="M2 12h20M5 8v8M8 6v12M16 6v12M19 8v8" {...s} />,
    home: fill ? (
      <path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill={color} />
    ) : (
      <path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" {...s} />
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" {...s} />
        <path d="M3 10h18M8 3v4M16 3v4" {...s} />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="18" rx="2.5" {...s} />
        <path d="M9 3h6v3H9zM9 12h6M9 16h4" {...s} />
      </>
    ),
    stats: <path d="M4 20V12M10 20V6M16 20v-9M22 20H2" {...s} />,
    person: (
      <>
        <circle cx="12" cy="8" r="4" {...s} />
        <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" {...s} />
      </>
    ),
    back: <path d="M15 5l-7 7 7 7" {...s} strokeWidth={2.6} />,
    chevron: <path d="M9 5l7 7-7 7" {...s} strokeWidth={2.6} />,
    circle: <circle cx="12" cy="12" r="9" {...s} strokeWidth={1.6} />,
    dots: (
      <>
        <circle cx="12" cy="5" r="1.8" fill={color} />
        <circle cx="12" cy="12" r="1.8" fill={color} />
        <circle cx="12" cy="19" r="1.8" fill={color} />
      </>
    ),
    jump: <path d="M12 3v10M8 9l4 4 4-4M5 21h14" {...s} />,
    strength: <path d="M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12" {...s} strokeWidth={2.4} />,
    close: <path d="M6 6l12 12M18 6 6 18" {...s} strokeWidth={2.4} />,
    list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" {...s} strokeWidth={2.4} />,
    chevronUp: <path d="M6 15l6-6 6 6" {...s} strokeWidth={2.4} />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" {...s} />
        <path d="M12 11v5M12 8h.01" {...s} strokeWidth={2.4} />
      </>
    ),
    share: <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" {...s} />,
    trend: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" {...s} />,
    arrowUp: <path d="M12 19V5M6 11l6-6 6 6" {...s} strokeWidth={2.4} />,
    arrowBack: <path d="M19 12H5M11 6l-6 6 6 6" {...s} strokeWidth={2.2} />,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" {...s} strokeWidth={2.6} />,
    play: <path d="M8 5.5v13l11-6.5z" fill={color} />,
  };
  return (
    <svg width={u(size)} height={u(size)} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      {paths[name]}
    </svg>
  );
}

// --- Bausteine -------------------------------------------------------------
function StatusBar() {
  return (
    <div
      className="absolute inset-x-0 top-0 z-30 flex items-center justify-between font-semibold text-white"
      style={{ height: u(54), padding: `${u(18)} ${u(32)} 0`, fontSize: u(16) }}
    >
      <span>9:41</span>
      <span className="flex items-center" style={{ gap: u(6) }}>
        <svg width={u(18)} height={u(12)} viewBox="0 0 18 12" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={i * 4.6} y={9 - i * 3} width="3.2" height={3 + i * 3} rx="1" fill="white" />
          ))}
        </svg>
        <svg width={u(26)} height={u(13)} viewBox="0 0 26 13" aria-hidden="true">
          <rect x="0.5" y="0.5" width="22" height="12" rx="3.5" fill="none" stroke="white" strokeOpacity="0.4" />
          <rect x="2.5" y="2.5" width="17" height="8" rx="2" fill="white" />
          <rect x="23.5" y="4" width="2" height="5" rx="1" fill="white" fillOpacity="0.4" />
        </svg>
      </span>
    </div>
  );
}

function Chip({ icon, dot, label }: { icon?: string; dot?: string; label: string }) {
  return (
    <span
      className="inline-flex items-center rounded-full"
      style={{
        gap: u(5),
        padding: `${u(5)} ${u(10)}`,
        background: "rgba(0,0,0,0.35)",
        border: "1px solid rgba(255,255,255,0.15)",
        fontSize: u(12),
        lineHeight: u(16),
        color: "rgba(255,255,255,0.75)",
      }}
    >
      {icon && <Icon name={icon} size={12} color={C.mid} />}
      {dot && <span className="rounded-full" style={{ width: u(6), height: u(6), background: dot }} />}
      {label}
    </span>
  );
}

function TabBar({ labels, active: activeIndex = 0 }: { labels: [string, string, string, string]; active?: number }) {
  const icons = ["home", "calendar", "clipboard", "stats"];
  const glass: CSSProperties = {
    background: "rgba(18,20,26,0.55)",
    border: "1px solid rgba(255,255,255,0.12)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
  };
  return (
    <div className="absolute inset-x-0 bottom-0 z-20" style={{ padding: `${u(8)} ${u(16)} ${u(30)}` }}>
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0"
        style={{ top: u(-36), background: "linear-gradient(to bottom, transparent, #000 60%)" }}
      />
      <div className="relative flex items-center" style={{ gap: u(10) }}>
        <div className="flex flex-1 rounded-full" style={{ ...glass, padding: `${u(10)} ${u(8)}` }}>
          {labels.map((label, i) => {
            const active = i === activeIndex;
            const color = active ? C.mid : C.muted;
            return (
              <div key={label} className="relative flex flex-1 flex-col items-center" style={{ gap: u(3) }}>
                {active && (
                  <span
                    className="absolute inset-x-0 rounded-full"
                    style={{ top: u(-6), bottom: u(-6), background: "rgba(61,158,203,0.18)" }}
                  />
                )}
                <span className="relative">
                  <Icon name={icons[i]} size={22} color={color} fill={active} />
                </span>
                <span className="relative font-medium" style={{ fontSize: u(10), lineHeight: u(14), color }}>
                  {label}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-center rounded-full" style={{ ...glass, width: u(60), height: u(60) }}>
          <Icon name="person" size={24} color={C.muted} />
        </div>
      </div>
    </div>
  );
}

// --- Screen 1: Heute -------------------------------------------------------
export function TodayScreen({ locale }: { locale: string }) {
  const de = locale === "de";
  return (
    <div className="absolute inset-0 overflow-hidden font-sans text-white" style={{ background: C.bg, containerType: "inline-size" }}>
      <StatusBar />
      <div className="absolute inset-0 flex flex-col" style={{ padding: `${u(62)} ${u(20)} ${u(110)}`, gap: u(20) }}>
        <h3 className="font-bold" style={{ fontSize: u(28), lineHeight: u(34), letterSpacing: u(-0.3) }}>
          {de ? "Heute" : "Today"}
        </h3>

        <div
          className="relative min-h-0 flex-1 overflow-hidden"
          style={{ borderRadius: u(20), boxShadow: `0 ${u(8)} ${u(16)} rgba(61,158,203,0.45)` }}
        >
          <img src="/images/app/squat_patterns.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(to bottom, transparent 35%, rgba(0,0,0,0.9) 100%)" }}
          />
          <div className="absolute flex flex-col" style={{ left: u(20), right: u(20), bottom: u(20), gap: u(8) }}>
            <span style={{ fontSize: u(12), lineHeight: u(16), color: C.muted }}>
              {de ? "Nächste Session" : "Next session"}
            </span>
            <span className="font-black" style={{ fontSize: u(34), lineHeight: u(38), letterSpacing: u(-0.5) }}>
              {de ? "Schwerpunkt Beine" : "Focus: Legs"}
            </span>
            <div className="flex flex-wrap" style={{ gap: u(6) }}>
              <Chip icon="time" label={de ? "60 Min." : "60 min"} />
              <Chip icon="barbell" label="Gym" />
              <Chip dot="#22c55e" label={de ? "Volle Intensität" : "Full intensity"} />
              <Chip icon="strength" label={de ? "Kraft" : "Strength"} />
              <Chip icon="jump" label={de ? "Sprünge" : "Jumps"} />
            </div>
          </div>
        </div>

        <div
          className="flex items-center justify-center rounded-full font-bold"
          style={{ height: u(56), background: C.gradient, fontSize: u(14), letterSpacing: u(0.5) }}
        >
          {de ? "Session starten" : "Start session"}
        </div>

        <div className="flex flex-col">
          <span style={{ fontSize: u(11), letterSpacing: u(1.2), color: C.muted, marginBottom: u(4) }}>
            {de ? "DIESE WOCHE NOCH" : "STILL THIS WEEK"}
          </span>
          <div className="flex items-center" style={{ gap: u(12), padding: `${u(8)} 0` }}>
            <Icon name="circle" size={22} color={C.subtle} />
            <div className="flex flex-1 flex-col">
              <span style={{ fontSize: u(14), lineHeight: u(20) }}>{de ? "Sprint-Einheit" : "Sprint session"}</span>
              <span style={{ fontSize: u(12), lineHeight: u(16), color: C.muted }}>
                {de ? "30 min · Empfohlen: Donnerstag" : "30 min · Recommended: Thursday"}
              </span>
            </div>
            <span className="flex items-center" style={{ fontSize: u(14), color: C.mid, gap: u(2) }}>
              {de ? "Planen" : "Plan"}
              <Icon name="chevron" size={14} color={C.mid} />
            </span>
          </div>
        </div>
      </div>
      <TabBar labels={de ? ["Heute", "Plan", "Tests", "Fortschritt"] : ["Today", "Plan", "Tests", "Progress"]} />
    </div>
  );
}

// --- Screen 2: Session-Detail ----------------------------------------------
type Row = { img: string; name: string; region: string; meta: string };

function SectionHeader({ label, caption }: { label: string; caption?: string }) {
  return (
    <div className="flex items-center" style={{ gap: u(10) }}>
      <span style={{ width: u(3), height: u(24), borderRadius: u(2), background: "linear-gradient(#14b8a6, #3b82f6)" }} />
      <span className="font-bold" style={{ ...gradientText, fontSize: u(14), letterSpacing: u(0.5) }}>
        {label}
      </span>
      {caption && (
        <span className="ml-auto flex items-center" style={{ gap: u(4), fontSize: u(12), color: C.muted }}>
          <Icon name="jump" size={14} color={C.muted} />
          {caption}
        </span>
      )}
    </div>
  );
}

function ExerciseRow({ row, n }: { row: Row; n: number }) {
  return (
    <div className="flex items-center" style={{ background: C.surface, borderRadius: u(14), padding: u(12), gap: u(12) }}>
      <div className="relative shrink-0 overflow-hidden" style={{ width: u(52), height: u(52), borderRadius: u(10) }}>
        <img src={row.img} alt="" className="h-full w-full object-cover" />
        <span
          className="absolute"
          style={{ bottom: u(2), left: u(4), fontSize: u(11), padding: `${u(1)} ${u(5)}`, borderRadius: u(6), background: "rgba(0,0,0,0.6)" }}
        >
          {n}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col" style={{ gap: u(2) }}>
        <span className="truncate" style={{ fontSize: u(16), lineHeight: u(22) }}>
          {row.name}
        </span>
        <span style={{ fontSize: u(12), lineHeight: u(16), color: C.muted }}>{row.region}</span>
        <span style={{ fontSize: u(12), lineHeight: u(16), color: C.subtle, marginTop: u(2) }}>{row.meta}</span>
      </div>
      <Icon name="dots" size={18} color={C.muted} />
    </div>
  );
}

export function SessionScreen({ locale }: { locale: string }) {
  const de = locale === "de";
  const warmup: Row[] = de
    ? [
        { img: "/images/app/mobility.jpg", name: "World's Greatest Stretch", region: "Hüfte", meta: "2 Sätze  ·  5 Wdh. pro Seite" },
        { img: "/images/app/sprints.jpg", name: "High Knees", region: "Ganzkörper", meta: "2 Sätze  ·  20 s" },
      ]
    : [
        { img: "/images/app/mobility.jpg", name: "World's Greatest Stretch", region: "Hips", meta: "2 sets  ·  5 reps per side" },
        { img: "/images/app/sprints.jpg", name: "High Knees", region: "Full body", meta: "2 sets  ·  20 s" },
      ];
  const power: Row[] = de
    ? [
        { img: "/images/app/vertical_jumps.jpg", name: "Box Jump", region: "Gesäß", meta: "4 Sätze  ·  5 Wdh.  ·  2 min Pause" },
        { img: "/images/app/reactive_jumps.jpg", name: "Depth Jump", region: "Waden", meta: "3 Sätze  ·  4 Wdh.  ·  2 min Pause" },
      ]
    : [
        { img: "/images/app/vertical_jumps.jpg", name: "Box Jump", region: "Glutes", meta: "4 sets  ·  5 reps  ·  2 min rest" },
        { img: "/images/app/reactive_jumps.jpg", name: "Depth Jump", region: "Calves", meta: "3 sets  ·  4 reps  ·  2 min rest" },
      ];

  return (
    <div className="absolute inset-0 overflow-hidden font-sans text-white" style={{ background: C.bg, containerType: "inline-size" }}>
      <StatusBar />
      {/* Foto-Banner */}
      <div className="absolute inset-x-0 top-0" style={{ height: u(290) }}>
        <img src="/images/app/squat_patterns.jpg" alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.45), transparent 55%)" }} />
        <div className="absolute inset-x-0 bottom-0" style={{ height: u(110), background: "linear-gradient(to bottom, transparent, #000)" }} />
      </div>
      <div
        className="absolute z-10 flex items-center justify-center rounded-full"
        style={{ left: u(16), top: u(62), width: u(40), height: u(40), background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.15)" }}
      >
        <Icon name="back" size={22} color="#fff" />
      </div>

      <div className="absolute inset-x-0 flex flex-col" style={{ top: u(182), padding: `0 ${u(20)}`, gap: u(6) }}>
        <span style={{ fontSize: u(12), letterSpacing: u(1.5), color: C.mid }}>TRAINING</span>
        <span className="font-bold" style={{ fontSize: u(28), lineHeight: u(34), letterSpacing: u(-0.3) }}>
          {de ? "Schwerpunkt Beine" : "Focus: Legs"}
        </span>
        <div className="flex flex-wrap" style={{ gap: u(6), marginTop: u(4) }}>
          <Chip icon="time" label="60 min" />
          <Chip icon="barbell" label="Gym" />
          <Chip dot="#22c55e" label={de ? "Volle Intensität" : "Full intensity"} />
        </div>

        <div className="flex flex-col" style={{ gap: u(24), marginTop: u(20) }}>
          <span style={{ fontSize: u(14), lineHeight: u(20), color: C.muted, marginTop: u(-4) }}>
            {de ? "Sprünge · Kniebeuge schwer · Hüftzug · Rumpf" : "Jumps · Heavy squat · Hip hinge · Core"}
          </span>

          <div
            className="flex"
            style={{
              borderRadius: u(20),
              padding: `${u(16)} 0`,
              background: "rgba(18,20,26,0.55)",
              border: "1px solid rgba(255,255,255,0.12)",
            }}
          >
            {[
              { v: "60", unit: de ? "Min." : "min", l: de ? "DAUER" : "DURATION" },
              { v: "9", l: de ? "ÜBUNGEN" : "EXERCISES" },
            ].map((s, i) => (
              <div
                key={s.l}
                className="flex flex-1 flex-col items-center"
                style={{ gap: u(4), borderLeft: i ? `1px solid ${C.divider}` : undefined }}
              >
                <span className="flex items-baseline" style={{ gap: u(3) }}>
                  <span className="font-medium" style={{ fontSize: u(22), lineHeight: u(28), letterSpacing: u(-0.5) }}>
                    {s.v}
                  </span>
                  {s.unit && <span style={{ fontSize: u(11), color: C.muted }}>{s.unit}</span>}
                </span>
                <span style={{ fontSize: u(10), letterSpacing: u(1), color: C.muted }}>{s.l}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col" style={{ gap: u(10) }}>
            <SectionHeader label={de ? "AUFWÄRMEN" : "WARM-UP"} />
            {warmup.map((r, i) => (
              <ExerciseRow key={r.name} row={r} n={i + 1} />
            ))}
          </div>
          <div className="flex flex-col" style={{ gap: u(10) }}>
            <SectionHeader label="POWER" caption={de ? "Sprünge" : "Jumps"} />
            {power.map((r, i) => (
              <ExerciseRow key={r.name} row={r} n={i + 3} />
            ))}
          </div>
        </div>
      </div>
      {/* Untere Kante blendet aus, damit der abgeschnittene Inhalt nicht hart endet */}
      <div className="absolute inset-x-0 bottom-0" style={{ height: u(90), background: "linear-gradient(to bottom, transparent, #000)" }} />
    </div>
  );
}

// --- Gemeinsame Teile für Übung, Chat, Score, Fortschritt --------------------
const glassCard: CSSProperties = {
  background: "rgba(18,20,26,0.55)",
  border: "1px solid rgba(255,255,255,0.12)",
  boxShadow: `0 ${u(4)} ${u(12)} rgba(0,0,0,0.15)`,
};

const card: CSSProperties = { background: C.surface, border: "1px solid #1f1f1f" };

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 overflow-hidden font-sans text-white" style={{ background: C.bg, containerType: "inline-size" }}>
      <StatusBar />
      {children}
    </div>
  );
}

function BottomFade({ height = 90 }: { height?: number }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10"
      style={{ height: u(height), background: "linear-gradient(to bottom, transparent, #000)" }}
    />
  );
}

// Glatte Kurve (Catmull-Rom → Bézier) in Punkt-Koordinaten, damit Strichstärken mitskalieren
function smoothPath(values: number[], w: number, h: number, pad = 6) {
  const min = Math.min(...values) - 2;
  const max = Math.max(...values) + 2;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, pad + (1 - (v - min) / (max - min)) * (h - pad * 2)]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1.map((n) => n.toFixed(1)).join(",")} ${c2.map((n) => n.toFixed(1)).join(",")} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return { line: d, area: `${d} L${w},${h} L0,${h} Z` };
}

function Sparkline({ values, w, h, id, glow }: { values: number[]; w: number; h: number; id: string; glow?: boolean }) {
  const { line, area } = smoothPath(values, w, h, glow ? 14 : 4);
  return (
    <svg width={u(w)} height={u(h)} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: "block" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3D9ECB" stopOpacity={glow ? 0.35 : 0.3} />
          <stop offset="1" stopColor="#3D9ECB" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      {glow && <path d={line} fill="none" stroke="#14b8a6" strokeWidth="14" strokeOpacity="0.06" strokeLinecap="round" />}
      {glow && <path d={line} fill="none" stroke="#14b8a6" strokeWidth="7" strokeOpacity="0.12" strokeLinecap="round" />}
      <path d={line} fill="none" stroke="#74c6b8" strokeWidth={glow ? 2.5 : 2} strokeLinecap="round" />
    </svg>
  );
}

function Trend({ value, size = 12 }: { value: string; size?: number }) {
  return (
    <span className="inline-flex items-center font-semibold" style={{ gap: u(4), fontSize: u(12), lineHeight: u(16), color: "#74c6b8" }}>
      <Icon name="trend" size={size} color="#74c6b8" />
      {value}
    </span>
  );
}

const tiers = [
  { min: 90, label: "APEX", color: "#FFD700" },
  { min: 85, label: "ELITE", color: "#A78BFA" },
  { min: 65, label: "ADVANCED", color: "#22D3EE" },
  { min: 45, label: "AVERAGE", color: "#C0C0C0" },
  { min: 25, label: "BEGINNER", color: "#CD7F32" },
  { min: 0, label: "NOVICE", color: "#94A3B8" },
];

function ScoreHero({ label, score, trend, chart, first, last, id }: { label: string; score: number; trend: string; chart: number[]; first: string; last: string; id: string }) {
  const tier = tiers.find((t) => score >= t.min)!;
  return (
    <div className="relative overflow-hidden" style={{ ...glassCard, borderRadius: u(20), paddingBottom: u(8) }}>
      <div
        className="absolute flex items-center justify-center rounded-full"
        style={{ top: u(12), right: u(12), width: u(36), height: u(36), background: "rgba(255,255,255,0.08)" }}
      >
        <Icon name="share" size={18} color="#fff" />
      </div>
      <div className="flex flex-col" style={{ padding: u(16), gap: u(2) }}>
        <span style={{ fontSize: u(12), lineHeight: u(16), letterSpacing: u(0.5), color: C.muted }}>{label}</span>
        <div className="flex items-center" style={{ gap: u(10) }}>
          <span className="font-bold" style={{ fontSize: u(40), lineHeight: u(46), letterSpacing: u(-1.5) }}>
            {score}
          </span>
          <span className="font-bold" style={{ fontSize: u(14), letterSpacing: u(1), color: tier.color }}>
            {tier.label}
          </span>
          <span className="inline-flex items-center rounded-full" style={{ background: "rgba(61,158,203,0.18)", padding: `${u(4)} ${u(10)}` }}>
            <Trend value={trend} size={13} />
          </span>
        </div>
      </div>
      <Sparkline values={chart} w={350} h={150} id={id} glow />
      <div className="flex justify-between" style={{ padding: `${u(4)} ${u(12)} 0`, fontSize: u(11) }}>
        <span style={{ color: "#666", opacity: 0.7 }}>{first}</span>
        <span style={{ color: "#74c6b8" }}>{last}</span>
      </div>
    </div>
  );
}

function ProgressHeader({ title, back }: { title?: string; back?: boolean }) {
  return (
    <div className="flex items-center justify-between" style={{ padding: `${u(8)} 0 ${u(12)}` }}>
      {back ? (
        <Icon name="arrowBack" size={26} color="#fff" />
      ) : (
        <span className="font-bold" style={{ fontSize: u(28), lineHeight: u(34), letterSpacing: u(-0.5) }}>
          {title}
        </span>
      )}
      <div className="flex rounded-full" style={{ background: C.surface, padding: u(3), gap: u(2) }}>
        {["3M", "6M", "1Y"].map((p) => (
          <span
            key={p}
            className="rounded-full font-bold"
            style={{
              padding: `${u(8)} ${u(12)}`,
              fontSize: u(14),
              lineHeight: u(20),
              letterSpacing: u(0.5),
              color: p === "6M" ? "#fff" : C.muted,
              background: p === "6M" ? C.gradient : undefined,
            }}
          >
            {p}
          </span>
        ))}
      </div>
    </div>
  );
}

// --- Screen 3: Übungsdetail ------------------------------------------------
export function ExerciseScreen({ locale }: { locale: string }) {
  const de = locale === "de";
  const steps = de
    ? [
        "Ca. eine Fußlänge vor der Box hüftbreit stehen.",
        "Hüfte kurz nach hinten schieben, Knie beugen, Arme schwingen nach hinten.",
        "Arme kräftig nach vorn-oben schwingen und explosiv abspringen.",
        "Knie in der Luft anziehen und mit beiden Füßen leise mittig auf der Box landen.",
        "Auf der Box ganz aufrichten.",
        "Kontrolliert heruntersteigen, neu aufstellen und die nächste Wiederholung starten.",
      ]
    : [
        "Stand hip-width about a foot's length in front of the box.",
        "Push your hips back briefly, bend your knees and swing your arms back.",
        "Swing your arms forward and up hard and jump explosively.",
        "Pull your knees up and land quietly with both feet in the middle of the box.",
        "Stand up fully on the box.",
        "Step down under control, reset and start the next rep.",
      ];
  const badge: CSSProperties = { ...card, padding: `${u(5)} ${u(12)}`, gap: u(5), fontSize: u(12), lineHeight: u(16), color: C.muted };
  return (
    <Screen>
      {/* Video-Hero */}
      <div className="absolute inset-x-0 top-0" style={{ height: u(440) }}>
        <img src="/images/app/vertical_jumps.jpg" alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.35), transparent 30%, transparent 60%, rgba(0,0,0,0.75))" }} />
        <div
          className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
          style={{ width: u(64), height: u(64), background: "rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.25)", backdropFilter: "blur(8px)" }}
        >
          <span style={{ marginLeft: u(4) }}>
            <Icon name="play" size={28} color="#fff" />
          </span>
        </div>
        {/* Video-Fortschritt */}
        <div className="absolute rounded-full" style={{ left: u(20), right: u(20), bottom: u(16), height: u(3), background: "rgba(255,255,255,0.25)" }}>
          <div className="h-full rounded-full" style={{ width: "38%", background: C.gradient }} />
        </div>
      </div>
      <div
        className="absolute z-10 flex items-center justify-center rounded-full"
        style={{ left: u(16), top: u(56), width: u(36), height: u(36), background: "rgba(0,0,0,0.4)" }}
      >
        <Icon name="close" size={20} color="#fff" />
      </div>

      <div className="absolute inset-x-0 flex flex-col" style={{ top: u(460), gap: u(20) }}>
        <div className="flex flex-col" style={{ padding: `0 ${u(20)}`, gap: u(10) }}>
          <span className="font-black" style={{ fontSize: u(34), lineHeight: u(40), letterSpacing: u(-0.5) }}>
            Box Jump
          </span>
          <div className="flex flex-wrap" style={{ gap: u(8) }}>
            <span className="inline-flex items-center rounded-full" style={badge}>
              <Icon name="jump" size={13} color={C.muted} />
              {de ? "Unterkörper Power" : "Lower Body Power"}
            </span>
            <span className="inline-flex items-center rounded-full" style={badge}>
              Lvl 2 – 5
            </span>
            <span className="inline-flex items-center rounded-full" style={badge}>
              {de ? "Gesäß" : "Glute"}
            </span>
          </div>
        </div>

        <div className="flex" style={{ ...card, margin: `0 ${u(20)}`, borderRadius: u(16), padding: u(14), gap: u(10) }}>
          <Icon name="info" size={18} color="#14b8a6" />
          <span style={{ fontSize: u(14), lineHeight: u(20), color: C.muted }}>
            {de
              ? "Explosiver beidbeiniger Sprung auf eine Box. Trainiert Sprungkraft und Explosivität, die Box reduziert die Landebelastung."
              : "Explosive two-foot jump onto a box. Builds lower-body power while the box reduces landing stress."}
          </span>
        </div>

        <div className="flex flex-col" style={{ ...card, margin: `0 ${u(20)}`, borderRadius: u(16) }}>
          <div className="flex items-center" style={{ padding: u(14), gap: u(10) }}>
            <Icon name="list" size={18} color={C.mid} />
            <span className="flex-1" style={{ fontSize: u(14), lineHeight: u(20) }}>
              {de ? "So geht's" : "How to"}
            </span>
            <Icon name="chevronUp" size={18} color={C.muted} />
          </div>
          <div className="flex flex-col" style={{ padding: `0 ${u(14)} ${u(14)}`, gap: u(12) }}>
            {steps.map((step, i) => (
              <div key={step} className="flex" style={{ gap: u(10) }}>
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{ width: u(22), height: u(22), border: `1px solid ${C.mid}`, fontSize: u(12), color: C.mid }}
                >
                  {i + 1}
                </span>
                <span style={{ fontSize: u(14), lineHeight: u(20), color: C.muted }}>{step}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col" style={{ padding: `0 ${u(20)}`, gap: u(10) }}>
          <span style={{ fontSize: u(11), letterSpacing: u(1), color: C.muted }}>EQUIPMENT</span>
          <span className="self-start rounded-full" style={{ ...card, padding: `${u(7)} ${u(14)}`, fontSize: u(12), lineHeight: u(16) }}>
            {de ? "Plyo-Box" : "Plyo box"}
          </span>
        </div>
      </div>
      <BottomFade height={110} />
    </Screen>
  );
}

// --- Screen 4: Onboarding-Chat ---------------------------------------------
type Msg = { from: "coach" | "user"; text: string };

function Avatar() {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: u(32), height: u(32), background: C.surface, border: `1px solid ${C.divider}` }}
    >
      <img src="/logo.svg" alt="" style={{ width: u(18), height: u(18) }} />
    </span>
  );
}

export function ChatScreen({ locale }: { locale: string }) {
  const de = locale === "de";
  const msgs: Msg[] = de
    ? [
        { from: "coach", text: "Hey, ich bin dein JEMP Coach. Wie heißt du?" },
        { from: "user", text: "Max" },
        { from: "coach", text: "Schön, dass du da bist, Max!" },
        { from: "coach", text: "Welchen Sport machst du, Max?" },
        { from: "user", text: "Fußball, Innenverteidiger" },
        { from: "coach", text: "Stark! Was willst du in den nächsten Wochen verbessern?" },
        { from: "user", text: "Schneller antreten und höher springen beim Kopfball" },
        { from: "coach", text: "Verstanden. Hattest du Verletzungen, auf die ich achten soll?" },
        { from: "user", text: "Bänderriss im rechten Sprunggelenk, vor einem Jahr" },
        { from: "coach", text: "Danke, darauf achtet dein Plan. Wie oft willst du pro Woche trainieren?" },
      ]
    : [
        { from: "coach", text: "Hey, I'm your JEMP coach. What's your name?" },
        { from: "user", text: "Max" },
        { from: "coach", text: "Great to have you here, Max!" },
        { from: "coach", text: "What sport do you do, Max?" },
        { from: "user", text: "Soccer, center back" },
        { from: "coach", text: "Nice! What do you want to improve over the next weeks?" },
        { from: "user", text: "Faster first step and higher jumps for headers" },
        { from: "coach", text: "Got it. Any injuries I should keep in mind?" },
        { from: "user", text: "Torn ankle ligament on the right, a year ago" },
        { from: "coach", text: "Thanks, your plan will take care of it. How often do you want to train per week?" },
      ];
  const chapters = [100, 60, 0, 0];
  const chips = de ? ["2× pro Woche", "3× pro Woche", "4× pro Woche"] : ["2× a week", "3× a week", "4× a week"];
  return (
    <Screen>
      <div className="absolute inset-x-0 flex flex-col" style={{ top: u(62), padding: `0 ${u(20)}`, gap: u(12) }}>
        <div className="flex items-center">
          <span style={{ width: u(28) }}>
            <Icon name="back" size={24} color="#fff" />
          </span>
          <span className="flex-1 text-center font-bold" style={{ fontSize: u(14), letterSpacing: u(0.8), marginRight: u(28) }}>
            {de ? "DEIN TRAINING · 2 VON 4" : "YOUR TRAINING · 2 OF 4"}
          </span>
        </div>
        <div className="flex" style={{ gap: u(6) }}>
          {chapters.map((fill, i) => (
            <span key={i} className="flex-1 overflow-hidden" style={{ height: u(3), borderRadius: u(2), background: "rgba(255,255,255,0.12)" }}>
              <span className="block h-full" style={{ width: `${fill}%`, background: C.gradient }} />
            </span>
          ))}
        </div>
      </div>

      <div className="absolute inset-x-0 flex flex-col justify-end" style={{ top: u(120), bottom: u(190), padding: `0 ${u(16)}`, gap: u(8) }}>
        {msgs.map((m, i) =>
          m.from === "coach" ? (
            <div key={i} className="flex items-end" style={{ gap: u(8), paddingRight: u(48) }}>
              {msgs[i + 1]?.from !== "coach" ? <Avatar /> : <span style={{ width: u(32) }} />}
              <span
                style={{ background: C.surface, padding: `${u(11)} ${u(15)}`, borderRadius: `${u(20)} ${u(20)} ${u(20)} ${u(6)}`, fontSize: u(16), lineHeight: u(22) }}
              >
                {m.text}
              </span>
            </div>
          ) : (
            <div key={i} className="flex justify-end" style={{ paddingLeft: u(64) }}>
              <span
                style={{
                  background: "linear-gradient(135deg, #14b8a6, #3b82f6)",
                  padding: `${u(11)} ${u(15)}`,
                  borderRadius: `${u(20)} ${u(20)} ${u(6)} ${u(20)}`,
                  fontSize: u(16),
                  lineHeight: u(22),
                }}
              >
                {m.text}
              </span>
            </div>
          ),
        )}
      </div>
      {/* Obere Kante des Verlaufs blendet unter dem Header aus */}
      <div className="absolute inset-x-0" style={{ top: u(112), height: u(60), background: "linear-gradient(#000, transparent)" }} />

      <div
        className="absolute inset-x-0 bottom-0 flex flex-col"
        style={{ padding: `${u(12)} ${u(16)} ${u(34)}`, gap: u(12), borderTop: `1px solid ${C.divider}`, background: "#000" }}
      >
        <div className="flex overflow-hidden" style={{ gap: u(8) }}>
          {chips.map((c) => (
            <span
              key={c}
              className="shrink-0 rounded-full font-medium"
              style={{ background: "#1f1f1f", padding: `${u(9)} ${u(14)}`, fontSize: u(14), lineHeight: u(20) }}
            >
              {c}
            </span>
          ))}
        </div>
        <div className="flex items-center" style={{ gap: u(10) }}>
          <span
            className="flex-1 font-medium"
            style={{ ...card, borderRadius: u(14), padding: `${u(12)} ${u(16)}`, fontSize: u(16), lineHeight: u(22), color: "#595959" }}
          >
            {de ? "Schreib einfach los …" : "Just start typing …"}
          </span>
          <span
            className="flex shrink-0 items-center justify-center rounded-full"
            style={{ width: u(44), height: u(44), background: C.gradient, opacity: 0.35 }}
          >
            <Icon name="arrowUp" size={22} color="#fff" />
          </span>
        </div>
      </div>
    </Screen>
  );
}

// --- Screen 5: Score (Fortschritt-Tab, Übersicht) ---------------------------
export function ScoreScreen({ locale }: { locale: string }) {
  const de = locale === "de";
  const tiles = [
    { l: de ? "Kraft" : "Strength", icon: "strength", v: 68, t: "+7", s: [52, 55, 58, 61, 64, 68] },
    { l: de ? "U-Körper Power" : "Lower Power", icon: "jump", v: 63, t: "+5", s: [54, 56, 55, 59, 61, 63] },
    { l: de ? "O-Körper Power" : "Upper Power", icon: "arrowUp", v: 58, t: "+4", s: [50, 52, 53, 55, 56, 58] },
    { l: "Sprints", icon: "time", v: 71, t: "+4", s: [62, 64, 66, 67, 69, 71] },
    { l: de ? "Mobilität" : "Mobility", icon: "person", v: 74, t: "+6", s: [60, 63, 66, 68, 71, 74] },
    { l: "COD", icon: "trend", v: 66, t: "+3", s: [60, 61, 63, 62, 64, 66] },
    { l: "Conditioning", icon: "stats", v: 77, t: "+8", s: [64, 66, 70, 72, 75, 77] },
  ];
  return (
    <Screen>
      <div className="absolute inset-x-0 flex flex-col" style={{ top: u(54), padding: `0 ${u(20)}` }}>
        <ProgressHeader title={de ? "Dein Fortschritt" : "Your Progress"} />
        <div className="flex flex-col" style={{ gap: u(20), marginTop: u(15) }}>
          <ScoreHero
            id="score-hero"
            label={de ? "GESAMT" : "OVERALL"}
            score={72}
            trend="+6"
            chart={[58, 60, 59, 63, 65, 64, 68, 70, 72]}
            first="66"
            last="72"
          />
          <div className="grid grid-cols-2" style={{ columnGap: "3.5%", rowGap: u(12) }}>
            {tiles.map((tile) => (
              <div key={tile.l} className="overflow-hidden" style={{ ...glassCard, borderRadius: u(16), paddingBottom: u(6) }}>
                <div className="flex flex-col" style={{ padding: u(12), gap: u(4) }}>
                  <span className="flex items-center" style={{ gap: u(5), fontSize: u(11), letterSpacing: u(0.3), color: C.muted }}>
                    <Icon name={tile.icon} size={14} color={C.muted} />
                    {tile.l}
                  </span>
                  <span className="flex items-center" style={{ gap: u(8) }}>
                    <span className="font-bold" style={{ fontSize: u(24), lineHeight: u(30), letterSpacing: u(-0.5) }}>
                      {tile.v}
                    </span>
                    <Trend value={tile.t} />
                  </span>
                </div>
                <div style={{ paddingTop: u(8) }}>
                  <Sparkline values={tile.s} w={169} h={40} id={`tile-${tile.icon}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <TabBar active={3} labels={de ? ["Heute", "Plan", "Tests", "Fortschritt"] : ["Today", "Plan", "Tests", "Progress"]} />
    </Screen>
  );
}

// --- Screen 6: Fortschritt einer Kategorie ---------------------------------
export function ProgressScreen({ locale }: { locale: string }) {
  const de = locale === "de";
  const rows = [
    { n: de ? "Klimmzüge" : "Pull-ups", d: de ? "6 → 8 Wdh." : "6 → 8 reps", s: 70, p: "+33 %", v: [6, 6, 7, 7, 8] },
    { n: de ? "Kniebeuge 1RM" : "Back squat 1RM", d: "80 → 95 kg", s: 71, p: "+19 %", v: [80, 85, 85, 90, 95] },
    { n: "Romanian Deadlift", d: "90 → 105 kg", s: 66, p: "+17 %", v: [90, 92, 97, 100, 105] },
    { n: de ? "Liegestütze" : "Push-ups", d: de ? "28 → 35 Wdh." : "28 → 35 reps", s: 62, p: "+25 %", v: [28, 30, 31, 33, 35] },
    { n: de ? "Kreuzheben 1RM" : "Deadlift 1RM", d: "110 → 125 kg", s: 69, p: "+14 %", v: [110, 112, 117, 120, 125] },
    { n: de ? "Bankdrücken 1RM" : "Bench press 1RM", d: de ? "65 → 72,5 kg" : "65 → 72.5 kg", s: 64, p: "+12 %", v: [65, 67, 67, 70, 72] },
  ];
  return (
    <Screen>
      <div className="absolute inset-x-0 flex flex-col" style={{ top: u(54), padding: `0 ${u(20)}` }}>
        <ProgressHeader back />
        <div className="flex flex-col" style={{ gap: u(20), marginTop: u(15) }}>
          <ScoreHero
            id="progress-hero"
            label={de ? "KRAFT" : "STRENGTH"}
            score={68}
            trend="+7"
            chart={[55, 56, 58, 58, 61, 63, 64, 66, 68]}
            first="61"
            last="68"
          />
          <span className="font-medium" style={{ fontSize: u(22), lineHeight: u(28), letterSpacing: u(-0.2) }}>
            Tests
          </span>
          <div className="flex flex-col" style={{ gap: u(8), marginTop: u(-8) }}>
            {rows.map((r, i) => (
              <div key={r.n} className="overflow-hidden" style={{ background: C.surface, borderRadius: u(14), paddingBottom: u(4) }}>
                <div className="flex items-start justify-between" style={{ padding: `${u(14)} ${u(14)} ${u(8)}` }}>
                  <div className="flex flex-col" style={{ gap: u(2) }}>
                    <span style={{ fontSize: u(15), lineHeight: u(22) }}>{r.n}</span>
                    <span style={{ fontSize: u(12), lineHeight: u(16), color: C.muted }}>{r.d}</span>
                  </div>
                  <div className="flex flex-col items-end" style={{ gap: u(2) }}>
                    <span className="font-medium" style={{ fontSize: u(20), lineHeight: u(24), letterSpacing: u(-0.5) }}>
                      {r.s}
                    </span>
                    <span className="font-medium" style={{ fontSize: u(12), color: "#74c6b8" }}>
                      {r.p}
                    </span>
                  </div>
                </div>
                <Sparkline values={r.v} w={350} h={32} id={`row-${i}`} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <BottomFade />
    </Screen>
  );
}
