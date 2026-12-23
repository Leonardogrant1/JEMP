import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";

// Lucide-Pfade (target, map-pin, trending-up), Strich in Mid-Gradient-Blau
const ICONS: Record<string, React.ReactNode> = {
  target: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  place: (
    <>
      <path d="M20 10c0 4.99-5.53 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.53 20.19 4 14.99 4 10a8 8 0 0 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  trend: (
    <>
      <path d="M16 7h6v6" />
      <path d="m22 7-8.5 8.5-5-5L2 17" />
    </>
  ),
};

export async function BenefitCards() {
  const t = await getTranslations("benefits");
  const items = t.raw("items") as { icon: string; title: string; text: string }[];

  return (
    <section className="px-6 py-28 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mb-14 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            {t("headline1")} <span className="bg-brand-gradient bg-clip-text text-transparent">{t("headline2")}</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/55 sm:text-lg">{t("subtitle")}</p>
        </Reveal>

        <div className="grid gap-4 sm:grid-cols-3 sm:gap-5">
          {items.map((item, i) => (
            <Reveal
              key={item.icon}
              delay={i * 100}
              className="rounded-3xl border border-white/8 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-7"
            >
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#289dce]/30 bg-[#289dce]/15">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#289dce"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {ICONS[item.icon]}
                </svg>
              </div>
              <h3 className="mb-2 text-xl font-bold tracking-tight">{item.title}</h3>
              <p className="leading-relaxed text-white/55">{item.text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
