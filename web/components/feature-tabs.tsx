import { getLocale, getTranslations } from "next-intl/server";
import { ChatScreen, ExerciseScreen, ProgressScreen, ScoreScreen, TodayScreen } from "@/components/app-screens";
import { FeatureTabsClient } from "@/components/feature-tabs-client";
import { PhoneFrame } from "@/components/phone-frame";
import { Reveal } from "@/components/reveal";

type Item = { screen: string; title: string; text: string };

export async function FeatureTabs() {
  const t = await getTranslations("features");
  const items = t.raw("items") as Item[];
  const locale = await getLocale();
  // Nachgebaute Screens, bis echte Screenshots unter public/images/screens/ liegen
  const mockups: Record<string, React.ReactNode> = {
    plan: <TodayScreen locale={locale} />,
    exercise: <ExerciseScreen locale={locale} />,
    chat: <ChatScreen locale={locale} />,
    score: <ScoreScreen locale={locale} />,
    progress: <ProgressScreen locale={locale} />,
  };

  return (
    <section id="features" className="px-6 py-28 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mb-16 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            {t("headline1")} <span className="bg-brand-gradient bg-clip-text text-transparent">{t("headline2")}</span>
          </h2>
        </Reveal>
        <FeatureTabsClient
          items={items.map(({ title, text }) => ({ title, text }))}
          phones={items.map((item) => (
            <PhoneFrame key={item.screen} screen={item.screen} alt={item.title} className="w-full" sizes="280px">
              {mockups[item.screen]}
            </PhoneFrame>
          ))}
        />
      </div>
    </section>
  );
}
