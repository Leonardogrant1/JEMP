import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { getExerciseShowcase, type ShowcaseExercise } from "@/lib/exercise-showcase";
import { getExerciseStats } from "@/lib/exercise-stats";

// Echte Übungs-Thumbnails aus der App, live aus Supabase (siehe lib/exercise-showcase.ts)
type Exercise = ShowcaseExercise;

function Row({ items }: { items: Exercise[] }) {
  // Inhalt doppelt, damit die Endlos-Animation (-50 %) nahtlos umspringt
  return (
    <div className="marquee group flex overflow-hidden">
      <div className="marquee-track flex shrink-0 gap-3 pr-3">
        {[...items, ...items].map((ex, i) => (
          <div
            key={`${ex.slug}-${i}`}
            aria-hidden={i >= items.length}
            className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#14171d] opacity-80 sm:h-32 sm:w-32"
          >
            <Image src={ex.src} alt={ex.name} fill sizes="128px" className="object-cover" />
          </div>
        ))}
      </div>
    </div>
  );
}

export async function ExerciseStatsBand() {
  const t = await getTranslations("exerciseStats");
  const locale = await getLocale();
  const stats = await getExerciseStats();
  const fmt = new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US");
  const items = await getExerciseShowcase();

  return (
    <section className="overflow-hidden py-20 sm:py-28">
      <Reveal className="mx-auto flex max-w-6xl flex-col items-center px-6 text-center">
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-sm text-white/60">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#289dce] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#289dce]" />
          </span>
          {t("growing")}
        </div>
        <div className="mt-6 flex flex-col items-center gap-2 sm:flex-row sm:gap-8">
          <p className="flex items-baseline gap-3">
            <span className="text-5xl font-black tracking-tight sm:text-6xl">{fmt.format(stats.total)}</span>
            <span className="text-white/55">{t("total")}</span>
          </p>
          <span className="hidden h-10 w-px bg-white/10 sm:block" />
          <p className="flex items-baseline gap-3">
            <span className="bg-brand-gradient bg-clip-text text-5xl font-black tracking-tight text-transparent sm:text-6xl">
              +{fmt.format(stats.newLast30Days)}
            </span>
            <span className="text-white/55">{t("new30")}</span>
          </p>
        </div>
      </Reveal>

      <div className="marquee-mask mt-10">
        <Row items={items} />
      </div>
    </section>
  );
}
