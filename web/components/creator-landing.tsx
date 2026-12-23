import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { CreatorApplicationForm } from "@/components/creator-application-form";
import { CreatorCalculator } from "@/components/creator-calculator";
import { PhoneFrame } from "@/components/phone-frame";
import { Reveal } from "@/components/reveal";

// Creator-Landingpage, schlank nach Affiliate-Vorbild: Hero → Rechner → Ablauf → Bewerbung → FAQ.
// Provision: 50 % vom Netto (nach MwSt. und Store-Gebühr), bei Neuabschluss und jeder Verlängerung.

function GradientText({ children }: { children: React.ReactNode }) {
  return <span className="bg-brand-gradient bg-clip-text text-transparent">{children}</span>;
}

function PhotoPhone({ src, alt, className }: { src: string; alt: string; className: string }) {
  return (
    <div className={`absolute w-[42%] max-w-[210px] ${className}`}>
      {/* Screen-Name ohne PNG → PhoneFrame zeigt das Foto als Inhalt */}
      <PhoneFrame screen={`creator-${alt}`} alt={alt} className="w-full">
        <Image src={src} alt="" fill sizes="210px" priority className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />
      </PhoneFrame>
    </div>
  );
}

export async function CreatorLanding() {
  const t = await getTranslations("creatorLanding");
  const steps = t.raw("steps.items") as { title: string; text: string }[];
  const faq = t.raw("faq.items") as { question: string; answer: string }[];

  return (
    <main>
      {/* Hero: mittig, zwei gekippte Handys mit Sportfotos, ein Button */}
      <section className="relative overflow-hidden px-6 pt-28 pb-20 sm:pt-32">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute left-1/2 top-24 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-[#289dce]/20 blur-[150px]" />
        </div>

        <div className="relative z-10 mx-auto max-w-3xl text-center">
          <div className="hero-in relative mx-auto h-[300px] max-w-[460px] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,black_50%,transparent)] [mask-image:linear-gradient(to_bottom,black_50%,transparent)] sm:h-[360px]" style={{ animationDelay: "0ms" }}>
            <PhotoPhone src="/images/sports/combat.jpg" alt="combat" className="left-[8%] top-6 -rotate-[9deg]" />
            <PhotoPhone src="/images/sports/athletics.jpg" alt="athletics" className="right-[8%] top-0 rotate-[8deg]" />
          </div>

          <div className="hero-in relative z-10 -mt-14" style={{ animationDelay: "100ms" }}>
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-sm font-semibold text-white/70">
              <span className="h-2 w-2 rounded-full bg-brand-cyan shadow-[0_0_10px] shadow-brand-cyan" />
              {t("hero.badge")}
            </span>
            <h1 className="text-[2.6rem] font-black leading-[1.05] tracking-tight sm:text-6xl">
              {t("hero.headline1")}
              <br />
              <GradientText>{t("hero.headline2")}</GradientText>
            </h1>
          </div>
          <div className="hero-in" style={{ animationDelay: "200ms" }}>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-white/60">{t("hero.subtitle")}</p>
          </div>
          <div className="hero-in mt-9" style={{ animationDelay: "300ms" }}>
            <a
              href="#bewerben"
              data-umami-event="creator-apply"
              data-umami-event-source="creator-hero"
              className="inline-flex items-center gap-2 rounded-full bg-brand-gradient px-8 py-4 font-bold text-white shadow-[0_10px_40px_-8px] shadow-[#289dce] transition-opacity hover:opacity-90"
            >
              {t("hero.cta")}
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </a>
          </div>
        </div>
      </section>

      {/* Verdienst-Rechner */}
      <section className="px-6 py-24 sm:py-32">
        <Reveal className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            {t("calculator.headline1")} <GradientText>{t("calculator.headline2")}</GradientText>
          </h2>
          <p className="mt-4 text-white/55 sm:text-lg">{t("calculator.subtitle")}</p>
        </Reveal>
        <Reveal delay={150}>
          <CreatorCalculator />
        </Reveal>
      </section>

      {/* Ablauf: drei Schritte nebeneinander */}
      <section className="px-6 pb-24 sm:pb-32">
        <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-3">
          {steps.map((step, i) => (
            <Reveal key={step.title} delay={i * 100} className="rounded-3xl border border-white/8 bg-white/[0.03] p-6 sm:p-7">
              <span className="bg-brand-gradient bg-clip-text text-5xl font-black leading-none text-transparent">{i + 1}</span>
              <h3 className="mt-4 text-lg font-black tracking-tight">{step.title}</h3>
              <p className="mt-1 leading-relaxed text-white/55">{step.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Bewerbung */}
      <section id="bewerben" className="relative scroll-mt-16 px-6 pb-24 sm:pb-32">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute left-1/2 top-1/3 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-[#289dce]/15 blur-[140px]" />
        </div>
        <div className="relative">
          <Reveal className="mb-10 text-center">
            <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
              {t("apply.headline1")} <GradientText>{t("apply.headline2")}</GradientText>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-white/55 sm:text-lg">{t("apply.subtitle")}</p>
          </Reveal>
          <CreatorApplicationForm embedded />
        </div>
      </section>

      {/* FAQ zweispaltig */}
      <section className="px-6 pb-28 sm:pb-36">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_1.6fr]">
          <Reveal>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-cyan">{t("faq.eyebrow")}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">{t("faq.headline")}</h2>
            <p className="mt-4 max-w-sm text-white/55">{t("faq.subtitle")}</p>
          </Reveal>
          <Reveal delay={150} className="flex flex-col">
            {faq.map((item) => (
              <details key={item.question} className="faq-item group border-b border-white/10 first:border-t">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-bold sm:text-lg [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/8 transition-transform group-open:rotate-45">
                    <svg className="h-3.5 w-3.5 text-white/70" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeWidth="2.5" d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                </summary>
                <p className="pb-5 leading-relaxed text-white/60">{item.answer}</p>
              </details>
            ))}
          </Reveal>
        </div>
      </section>
    </main>
  );
}
