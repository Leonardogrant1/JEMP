import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";

export async function Testimonials() {
  const t = await getTranslations("testimonials");
  const items = t.raw("items") as { quote: string; name: string; role: string }[];

  return (
    <section id="testimonials" className="border-y border-white/5 bg-[#101318] px-6 py-28 sm:py-36">
      <div className="mx-auto max-w-5xl">
        <Reveal className="mb-14 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            {t("headline1")} <span className="bg-brand-gradient bg-clip-text text-transparent">{t("headline2")}</span>
          </h2>
        </Reveal>

        {/* Kompakte Karten, zentriert umbrechend: 3 oben, Rest mittig darunter */}
        <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
          {items.map((item, i) => (
            <Reveal
              key={item.name}
              delay={(i % 3) * 120}
              className="flex w-full flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.05] p-6 shadow-[0_8px_24px_rgba(0,0,0,0.25)] sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-sm font-black uppercase">
                  {item.name.charAt(0)}
                </span>
                <p className="truncate text-lg font-bold">{item.name}</p>
              </div>
              <p className="text-[15px] leading-relaxed text-white/80">{item.quote}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
