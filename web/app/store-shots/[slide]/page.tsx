/* eslint-disable @next/next/no-img-element -- Store-Screenshots werden nur lokal gerendert */
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { ChatScreen, ExerciseScreen, ProgressScreen, ScoreScreen, SessionScreen, TodayScreen } from "@/components/app-screens";
import { PhoneFrame } from "@/components/phone-frame";
import { SvgIcon } from "@/components/ion-icon";
import { BACKGROUND } from "../backgrounds";
import { POPOUTS } from "../popouts";
import { ReviewsShot } from "../reviews";

// App-Store-Screenshots als HTML. Leinwand 440×956 CSS-px, gerendert mit Faktor 3
// → 1320×2868 (iPhone 6,9"). Nur lokal (next dev); in Produktion gibt es die Route nicht.
// Aufruf: /store-shots/<slide>?locale=de|en  — Render: node scripts/render-store-shots.mjs

type Locale = "de" | "en";
type Slide = {
  /** ohne Headline: Logo + JEMP wie der erste Cal-AI-Screenshot */
  headline?: Record<Locale, [string, string]>;
  screen?: (locale: Locale) => ReactNode;
  /** eigener Inhalt statt Headline + Handy (z. B. Bewertungen) */
  custom?: (locale: Locale) => ReactNode;
  proof?: boolean;
  chips?: { label: Record<Locale, string>; value: Record<Locale, string>; style: React.CSSProperties }[];
};

const SLIDES: Record<string, Slide> = {
  "1-today": {
    screen: (l) => <TodayScreen locale={l} />,
  },
  "2-chat": {
    headline: { de: ["Erzähl JEMP,", "was du brauchst."], en: ["Tell JEMP", "what you need."] },
    screen: (l) => <ChatScreen locale={l} />,
  },
  "3-session": {
    headline: { de: ["Dein Plan.", "Für deinen Sport."], en: ["Your plan.", "For your sport."] },
    screen: (l) => <SessionScreen locale={l} />,
  },
  "4-exercise": {
    headline: { de: ["Jede Übung", "im Video erklärt."], en: ["Every exercise", "explained on video."] },
    screen: (l) => <ExerciseScreen locale={l} />,
  },
  "5-score": {
    headline: { de: ["Miss deine", "Athletik."], en: ["Measure your", "athleticism."] },
    screen: (l) => <ScoreScreen locale={l} />,
  },
  "6-progress": {
    headline: { de: ["Sieh, wie du", "besser wirst."], en: ["See yourself", "get better."] },
    screen: (l) => <ProgressScreen locale={l} />,
  },
  "7-reviews": {
    custom: (l) => <ReviewsShot locale={l} />,
  },
};

function Proof({ locale }: { locale: Locale }) {
  const laurel = (side: "left" | "right") => <SvgIcon src={`/images/icons/laurel_${side}.svg`} size="46px" color="#0b0d12" />;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 18 }}>
      {laurel("left")}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 13, letterSpacing: 3, color: "#facc15" }}>★★★★★</div>
        <div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.1 }}>4,8</div>
        <div style={{ fontSize: 11, color: "rgba(11,13,18,0.55)" }}>
          {locale === "de" ? "über 10.000 Athleten" : "10,000+ athletes"}
        </div>
      </div>
      {laurel("right")}
    </div>
  );
}

// Android: Handy-Gruppe (iPhone-Koordinaten ab y 238, 718 hoch) passt in 800 − 222
const ANDROID_TOP = 222;
const ANDROID_SCALE = (800 - ANDROID_TOP) / 718;

export default async function StoreShot({
  params,
  searchParams,
}: {
  params: Promise<{ slide: string }>;
  searchParams: Promise<{ locale?: string; device?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { slide } = await params;
  const { locale: rawLocale, device: rawDevice } = await searchParams;
  const ipad = rawDevice === "ipad";
  const android = rawDevice === "android";
  const tablet = rawDevice === "tablet";
  // iPhone 6,9": 440×956 ×3 = 1320×2868 · iPad 13": 1032×1376 ×2 = 2064×2752 · Play 9:16: 450×800 ×2,4 = 1080×1920
  // Play-Tablet 9:16: 540×960 ×3 = 1620×2880
  const W = ipad ? 1032 : android ? 450 : tablet ? 540 : 440;
  const H = ipad ? 1376 : android ? 800 : tablet ? 960 : 956;
  const locale: Locale = rawLocale === "en" ? "en" : "de";
  const s = SLIDES[slide];
  if (!s) notFound();

  const header = s.headline ? (
    <div style={{ position: "relative", paddingTop: 78, textAlign: "center" }}>
      {s.proof && <Proof locale={locale} />}
      <h1 style={{ margin: 0, fontSize: 44, fontWeight: 900, lineHeight: 1.04, letterSpacing: -1 }}>
        {s.headline[locale][0]}
        <br />
        {s.headline[locale][1]}
      </h1>
    </div>
  ) : (
    <div style={{ position: "relative", height: 238, display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
      <img src="/images/icons/logo.svg" alt="" style={{ height: 58 }} />
      <span style={{ fontSize: 60, fontWeight: 900, letterSpacing: -1.5, lineHeight: 1 }}>JEMP</span>
    </div>
  );
  const pop = POPOUTS[slide];
  // Auf dem iPad liegen Headline, Bewertungen und Pop-outs als 440er-Ebene vergrößert über der Fläche
  const layer = (zoom: number, top: number, children: ReactNode, height?: number) => (
    <div style={{ position: "absolute", left: (W - 440 * zoom) / 2, top, width: 440, height, transform: `scale(${zoom})`, transformOrigin: "0 0" }}>{children}</div>
  );

  return (
    <div
      id="shot"
      lang={locale}
      style={{ position: "relative", width: W, height: H, overflow: "hidden", background: BACKGROUND, color: "#0b0d12", fontFamily: "Satoshi, sans-serif" }}
    >
      <style>{`@font-face{font-family:"Ionicons";src:url("/fonts/Ionicons.ttf") format("truetype");font-display:block}nextjs-portal{display:none!important}`}</style>

      {s.custom ? (
        ipad ? layer(1.42, 0, s.custom(locale)) : s.custom(locale)
      ) : ipad ? (
        <>
          {layer(1.9, 0, header)}
          <div style={{ position: "absolute", left: "50%", top: 450, transform: "translateX(-50%)", width: 680 }}>
            <IpadFrame>{s.screen?.(locale)}</IpadFrame>
          </div>
          {pop && layer(2, 0, pop.render({ locale, top: pop.ipadTop }), H / 2)}
        </>
      ) : tablet ? (
        <>
          {layer(1.15, 0, header)}
          <div style={{ position: "absolute", left: "50%", top: 290, transform: "translateX(-50%)", width: 400 }}>
            <IpadFrame aspect="10 / 16" radius={[30, 20]} pad={11}>{s.screen?.(locale)}</IpadFrame>
          </div>
          {pop && layer(1.2, 0, pop.render({ locale, top: pop.tabletTop }), H / 1.2)}
        </>
      ) : android ? (
        <>
          {/* Play 9:16 ist kürzer: Headline wie beim iPhone, Handy samt Pop-out als Gruppe verkleinert */}
          {layer(1, 0, header)}
          {layer(
            ANDROID_SCALE,
            ANDROID_TOP,
            <>
              <div style={{ position: "absolute", left: 62, top: 0, width: 316 }}>
                <PhoneFrame android screen={`store-${slide}`} alt="" style={{ background: "#111214", boxShadow: "0 30px 60px -18px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.08)" }}>
                  {s.screen?.(locale)}
                </PhoneFrame>
              </div>
              {pop?.render({ locale, top: pop.top - 238 })}
            </>,
            718,
          )}
        </>
      ) : (
        <>
          {header}
          <div style={{ position: "absolute", left: "50%", top: 238, transform: "translateX(-50%)", width: 316 }}>
            <PhoneFrame screen={`store-${slide}`} alt="" style={{ background: "#111214", boxShadow: "0 30px 60px -18px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.08)" }}>
              {s.screen?.(locale)}
            </PhoneFrame>
          </div>
          {pop?.render({ locale, top: pop.top })}
        </>
      )}
    </div>
  );
}

/** iPad Pro 13" im Hochformat (3:4). Die App-Screens rechnen über --u mit 600 pt Breite. */
function IpadFrame({ children, aspect = "3 / 4", radius = [44, 30], pad = 16 }: { children: ReactNode; aspect?: string; radius?: [number, number]; pad?: number }) {
  return (
    <div style={{ background: "#111214", padding: pad, borderRadius: radius[0], boxShadow: "0 40px 80px -24px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.08)" }}>
      <div
        style={{
          position: "relative",
          aspectRatio: aspect,
          overflow: "hidden",
          borderRadius: radius[1],
          background: "#000",
          containerType: "inline-size",
          // 600 statt 1032 pt: dieselben Bausteine größer, sonst ist auf dem Screenshot kaum etwas lesbar
          ["--u" as string]: "calc(100cqw / 600)",
        }}
      >
        {children}
      </div>
    </div>
  );
}
