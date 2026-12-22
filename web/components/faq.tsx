import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";

export async function Faq() {
  const t = await getTranslations("faq");
  const items = t.raw("items") as { question: string; answer: string }[];

  return (
    <section id="faq" className="px-6 py-28 sm:py-36">
      <div className="mx-auto max-w-3xl">
        <Reveal className="mb-12 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            {t("headline1")} <span className="bg-brand-gradient bg-clip-text text-transparent">{t("headline2")}</span>
          </h2>
        </Reveal>

        <Reveal delay={150} className="flex flex-col gap-3">
          {items.map((item, i) => (
            <details
              key={i}
              className="faq-item group rounded-2xl border border-white/8 bg-white/[0.03] px-5 transition-colors open:border-[#289dce]/40 open:bg-[#289dce]/[0.06] sm:px-6"
            >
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
  );
}
