import { getLocale, getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { StoreBadges } from "@/components/store-badges";

// Lorbeerzweig: Blätter paarweise entlang eines Bogens, nach oben kleiner werdend; rechts gespiegelt
const LEAF_FULL = "M0 0C4-4.2 10.5-4.6 15 0C10.5 4.6 4 4.2 0 0Z";

function laurelLeaves() {
  const [cx, cy, r] = [64, 60, 52];
  const leaves: { x: number; y: number; rot: number; s: number }[] = [];
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const theta = ((105 + t * 140) * Math.PI) / 180;
    const x = cx + r * Math.cos(theta);
    const y = cy + r * Math.sin(theta);
    const tangent = (Math.atan2(Math.cos(theta), -Math.sin(theta)) * 180) / Math.PI;
    const s = 1.25 - t * 0.45;
    leaves.push({ x, y, rot: tangent - 42, s }, { x, y, rot: tangent + 42, s });
  }
  const end = ((105 + 140) * Math.PI) / 180;
  const top = { x: cx + r * Math.cos(end), y: cy + r * Math.sin(end), rot: (Math.atan2(Math.cos(end), -Math.sin(end)) * 180) / Math.PI, s: 0.7 };
  return { leaves: [...leaves, top], stem: { cx, cy, r } };
}

function Laurel({ flip = false }: { flip?: boolean }) {
  const { leaves, stem } = laurelLeaves();
  const a0 = (105 * Math.PI) / 180;
  const a1 = (245 * Math.PI) / 180;
  const p = (a: number) => `${(stem.cx + stem.r * Math.cos(a)).toFixed(1)} ${(stem.cy + stem.r * Math.sin(a)).toFixed(1)}`;
  return (
    <svg
      className={`h-28 w-auto shrink-0 overflow-visible sm:h-36 ${flip ? "-scale-x-100" : ""}`}
      viewBox="-6 -8 70 136"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="laurel-fill" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#f5c451" stopOpacity="0.95" />
          <stop offset="1" stopColor="#f5c451" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <path d={`M${p(a0)} A${stem.r} ${stem.r} 0 0 1 ${p(a1)}`} fill="none" stroke="url(#laurel-fill)" strokeWidth="1.6" strokeLinecap="round" />
      {leaves.map((l, i) => (
        <path
          key={i}
          d={LEAF_FULL}
          fill="url(#laurel-fill)"
          transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.rot.toFixed(1)}) scale(${l.s.toFixed(2)})`}
        />
      ))}
    </svg>
  );
}

export async function FinalCta() {
  const t = await getTranslations("finalCta");
  const locale = await getLocale();

  return (
    <section id="download" className="relative overflow-hidden px-6 py-32 sm:py-40">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[480px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#289dce]/20 blur-[140px]" />
      </div>
      <Reveal className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        {/* Auszeichnung: Bewertung zwischen zwei Lorbeerzweigen */}
        <div className="flex items-center gap-2 sm:gap-4">
          <Laurel />
          <div className="flex flex-col items-center">
            <span className="text-6xl font-black leading-none tracking-tight sm:text-7xl">{t("rating")}</span>
            <span className="mt-2 text-lg tracking-[0.2em] text-[#f5c451] sm:text-xl" aria-hidden="true">
              ★★★★★
            </span>
            <span className="mt-1 text-xs font-medium uppercase tracking-wider text-white/50">{t("ratingLabel")}</span>
          </div>
          <Laurel flip />
        </div>
        <h2 className="mt-10 text-3xl font-black tracking-tight sm:text-5xl">{t("headline")}</h2>
        <p className="mt-4 text-white/60 sm:text-lg">{t("subtitle")}</p>
        <StoreBadges source="final" locale={locale} className="mt-9 justify-center" />
        <p className="mt-4 text-sm text-white/40">{t("trialNote")}</p>
      </Reveal>
    </section>
  );
}
