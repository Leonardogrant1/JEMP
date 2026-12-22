import { getLocale, getTranslations } from "next-intl/server";
import { SessionScreen, TodayScreen } from "@/components/app-screens";
import { PhoneFrame } from "@/components/phone-frame";
import { AdaptiveStoreBadges } from "@/components/adaptive-store-badges";

function Chip({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div
      className={`absolute z-20 rounded-2xl border border-white/15 bg-[#14171d]/85 px-3.5 py-2 shadow-xl shadow-black/40 backdrop-blur-md ${className}`}
    >
      <p className="text-[11px] leading-tight text-white/55">{label}</p>
      <p className="text-sm font-bold leading-tight text-white">{value}</p>
    </div>
  );
}

// Handgezeichneter Pfeil zwischen den beiden Handys (wie eine Notiz auf dem Whiteboard)
function ScribbleArrow({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 120 80" fill="none" aria-hidden="true">
      <path
        d="M4 52c18-2 34-6 46-18 9-9 9-24-2-25-10-1-13 13-6 22 10 13 33 18 66 12"
        stroke="#289dce"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M100 36l10 7-12 5" stroke="#289dce" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export async function Hero() {
  const t = await getTranslations("hero");
  const locale = await getLocale();

  return (
    <section className="relative overflow-hidden px-6 pt-32 pb-20 sm:pt-40 lg:pb-28">
      {/* Weiche Marken-Lichter statt Foto-Hintergrund */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -top-40 right-[-10%] h-[620px] w-[620px] rounded-full bg-brand-blue/20 blur-[140px]" />
        <div className="absolute top-40 left-[-15%] h-[520px] w-[520px] rounded-full bg-brand-cyan/15 blur-[140px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      </div>

      <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-[1.15fr_1fr]">
        <div className="text-center lg:text-left">
          <div className="hero-in" style={{ animationDelay: "0ms" }}>
            <div className="mb-7 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-4">
              <div className="flex -space-x-2">
                {/* Unsplash-Lizenz (frei, ohne Namensnennung) */}
                {[1, 2, 3].map((n) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={n}
                    src={`/images/avatars/${n}.jpg`}
                    alt=""
                    width={28}
                    height={28}
                    className="h-7 w-7 rounded-full border-2 border-brand-bg object-cover"
                  />
                ))}
              </div>
              <span className="text-sm text-white/70">
                {t("proofPrefix")} <span className="font-bold text-white">{t("proofCount")}</span> · ★{" "}
                <span className="font-bold text-white">{t("rating")}</span>
              </span>
            </div>
          </div>

          <div className="hero-in" style={{ animationDelay: "100ms" }}>
            <h1 className="mb-6 text-[2.6rem] font-black leading-[1.05] tracking-tight sm:text-6xl lg:text-[3.1rem] xl:text-[3.5rem]">
              {t("headline1")}
              <br />
              <span className="bg-brand-gradient bg-clip-text text-transparent">{t("headline2")}</span>
            </h1>
          </div>

          <div className="hero-in" style={{ animationDelay: "200ms" }}>
            <p className="mx-auto mb-9 max-w-lg text-lg leading-relaxed text-white/60 lg:mx-0">{t("subtitle")}</p>
          </div>

          <div className="hero-in" style={{ animationDelay: "300ms" }}>
            <AdaptiveStoreBadges source="hero" locale={locale} className="justify-center lg:justify-start" />
            <p className="mt-4 text-sm text-white/40">{t("trialNote")}</p>
          </div>
        </div>

        {/* Zwei gekippte Handys mit schwebenden Etiketten */}
        <div className="hero-in relative mx-auto h-[520px] w-full max-w-[520px] sm:h-[600px]" style={{ animationDelay: "150ms" }}>
          <div className="absolute left-[2%] top-[9%] w-[44%] -rotate-[7deg]">
            <PhoneFrame screen="plan" alt={t("screenPlan")} priority className="w-full">
              <TodayScreen locale={locale} />
            </PhoneFrame>
          </div>
          <div className="absolute right-[2%] top-0 w-[44%] rotate-[6deg]">
            <PhoneFrame screen="session" alt={t("screenSession")} priority className="w-full">
              <SessionScreen locale={locale} />
            </PhoneFrame>
          </div>
          <ScribbleArrow className="absolute left-[38%] top-[44%] z-20 hidden w-28 sm:block" />

          <Chip label={t("chip1Label")} value={t("chip1Value")} className="left-[-6%] top-[40%] -rotate-3" />
          <Chip label={t("chip2Label")} value={t("chip2Value")} className="left-[6%] top-[3%] -rotate-2" />
          <Chip label={t("chip3Label")} value={t("chip3Value")} className="bottom-[13%] right-[-5%] rotate-2" />
        </div>
      </div>
    </section>
  );
}
