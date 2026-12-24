/* eslint-disable @next/next/no-img-element -- Store-Screenshots werden nur lokal gerendert */
import type { CSSProperties, ReactNode } from "react";
import { Ion, SvgIcon } from "@/components/ion-icon";

// Herausragende Elemente wie bei Cal AI: ein Baustein des App-Screens, vergrößert und
// über den Handyrand gezogen. Farben wie in der App (constants/theme.ts, Dark Mode).
// Positionen in Leinwand-px (440×956); das Handy liegt bei x 62–378, y 238–925.
type Locale = "de" | "en";

const MID = "#3D9ECB";
const MUTED = "#bfbfbf";
const SURFACE = "#141414";
const TREND = "#74c6b8";

const shadow = "0 24px 50px -12px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.06)";

function Pop({ style, children }: { style: CSSProperties; children: ReactNode }) {
  return (
    <div style={{ position: "absolute", zIndex: 20, color: "#fff", fontFamily: "Satoshi, sans-serif", boxShadow: shadow, ...style }}>
      {children}
    </div>
  );
}

function Chip({ icon, svg, dot, label }: { icon?: string; svg?: string; dot?: string; label: string }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 12px",
        borderRadius: 999,
        border: "1px solid rgba(255,255,255,0.15)",
        background: "rgba(255,255,255,0.05)",
        fontSize: 14,
        color: "rgba(255,255,255,0.8)",
      }}
    >
      {icon && <Ion name={icon} size="15px" color={MID} />}
      {svg && <SvgIcon src={svg} size="15px" color={MID} />}
      {dot && <span style={{ width: 8, height: 8, borderRadius: 99, background: dot }} />}
      {label}
    </span>
  );
}

function TodayPop({ locale, top }: { locale: Locale; top: number }) {
  const de = locale === "de";
  return (
    <Pop style={{ left: 26, right: 26, top, padding: "20px 22px", borderRadius: 26, background: SURFACE }}>
      <div style={{ fontSize: 14, color: MUTED }}>{de ? "Nächste Session" : "Next session"}</div>
      <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: -0.6, lineHeight: 1.15, margin: "4px 0 14px" }}>
        {de ? "Schwerpunkt Beine" : "Focus: Legs"}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Chip icon="time-outline" label={de ? "60 Min." : "60 min"} />
        <Chip icon="barbell-outline" label="Gym" />
        <Chip svg="/images/icons/strength_white.svg" label={de ? "Kraft" : "Strength"} />
        <Chip svg="/images/icons/jump_white.svg" label={de ? "Sprünge" : "Jumps"} />
      </div>
    </Pop>
  );
}

function ChatPop({ locale, top }: { locale: Locale; top: number }) {
  const de = locale === "de";
  return (
    <>
      <Pop
        style={{
          right: 22,
          top,
          maxWidth: 320,
          padding: "16px 20px",
          borderRadius: "26px 26px 8px 26px",
          background: "linear-gradient(135deg, #14b8a6, #3b82f6)",
          fontSize: 20,
          lineHeight: 1.35,
          fontWeight: 500,
        }}
      >
        {de ? "Bänderriss im rechten Sprunggelenk, vor einem Jahr" : "Torn ankle ligament on the right, a year ago"}
      </Pop>
    </>
  );
}

function SessionPop({ locale, top }: { locale: Locale; top: number }) {
  const de = locale === "de";
  return (
    <Pop style={{ left: 26, right: 26, top, padding: 16, borderRadius: 22, background: SURFACE, display: "flex", alignItems: "center", gap: 16 }}>
      <img src="/images/app/vertical_jumps.jpg" alt="" style={{ width: 76, height: 76, borderRadius: 14, objectFit: "cover" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>Box Jump</div>
        <div style={{ fontSize: 15, color: MUTED }}>{de ? "Gesäß" : "Glutes"}</div>
        <div style={{ fontSize: 15, color: "#8c8c8c", marginTop: 2 }}>
          {de ? "4 Sätze · 5 Wdh. · 2 min Pause" : "4 sets · 5 reps · 2 min rest"}
        </div>
      </div>
    </Pop>
  );
}

function ExercisePop({ locale, top }: { locale: Locale; top: number }) {
  const de = locale === "de";
  const steps = de
    ? ["Ca. eine Fußlänge vor der Box hüftbreit stehen.", "Hüfte nach hinten, Knie beugen, Arme schwingen zurück.", "Arme nach vorn-oben schwingen und explosiv abspringen."]
    : ["Stand hip-width a foot's length in front of the box.", "Hips back, bend your knees, swing your arms back.", "Swing your arms up and jump explosively."];
  return (
    <Pop style={{ left: 26, right: 26, top, padding: "18px 20px", borderRadius: 24, background: SURFACE }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <Ion name="list" size="22px" color={MID} />
        <span style={{ fontSize: 19, fontWeight: 700 }}>{de ? "So geht's" : "How to"}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {steps.map((s, i) => (
          <div key={s} style={{ display: "flex", gap: 12 }}>
            <span
              style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 99, border: `1.5px solid ${MID}`, color: MID, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              {i + 1}
            </span>
            <span style={{ fontSize: 16, lineHeight: 1.4, color: MUTED }}>{s}</span>
          </div>
        ))}
      </div>
    </Pop>
  );
}

function ScorePop({ locale, top }: { locale: Locale; top: number }) {
  const de = locale === "de";
  return (
    <Pop style={{ left: 26, right: 26, top, padding: "18px 22px", borderRadius: 24, background: SURFACE }}>
      <div style={{ fontSize: 14, letterSpacing: 0.6, color: MUTED }}>{de ? "GESAMT" : "OVERALL"}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.1 }}>72</span>
        <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: 1.4, color: "#22D3EE" }}>ADVANCED</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 18, fontWeight: 600, color: TREND, marginLeft: "auto" }}>
          <Ion name="trending-up" size="20px" color={TREND} />
          +6
        </span>
      </div>
    </Pop>
  );
}

function ProgressPop({ locale, top }: { locale: Locale; top: number }) {
  const de = locale === "de";
  return (
    <Pop style={{ left: 26, right: 26, top, padding: "18px 22px", borderRadius: 22, background: SURFACE, display: "flex", alignItems: "center" }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{de ? "Klimmzüge" : "Pull-ups"}</div>
        <div style={{ fontSize: 16, color: MUTED }}>{de ? "6 → 8 Wdh." : "6 → 8 reps"}</div>
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>70</div>
        <div style={{ fontSize: 16, fontWeight: 600, color: TREND }}>+33 %</div>
      </div>
    </Pop>
  );
}

// top: Leinwand-px auf dem iPhone (440 breit); ipadTop: px in der 440er-Ebene, die auf dem
// iPad 2× vergrößert über dem Gerät liegt; tabletTop: dasselbe für das Play-Tablet (1,2×)
// (siehe app/store-shots/[slide]/page.tsx)
export const POPOUTS: Record<string, { render: (p: { locale: Locale; top: number }) => ReactNode; top: number; ipadTop: number; tabletTop: number }> = {
  "1-today": { render: TodayPop, top: 560, ipadTop: 419, tabletTop: 513 },
  "2-chat": { render: ChatPop, top: 622, ipadTop: 499, tabletTop: 593 },
  "3-session": { render: SessionPop, top: 752, ipadTop: 558, tabletTop: 620 },
  "4-exercise": { render: ExercisePop, top: 660, ipadTop: 433, tabletTop: 547 },
  "5-score": { render: ScorePop, top: 318, ipadTop: 295, tabletTop: 311 },
  "6-progress": { render: ProgressPop, top: 586, ipadTop: 473, tabletTop: 485 },
};
