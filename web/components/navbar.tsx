import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { DownloadLink } from "@/components/download-link";
import { StoreBadges } from "@/components/store-badges";
import { LanguagePicker } from "./language-picker";

export async function Navbar() {
  const t = await getTranslations("nav");
  const locale = await getLocale();
  const creatorHref = locale === "de" ? "/creator-application" : `/${locale}/creator-application`;
  const home = locale === "de" ? "/" : `/${locale}`;
  const linkCls = "text-sm font-medium text-white/60 hover:text-white transition-colors";

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-brand-bg/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <a href={home} className="flex items-center gap-2.5">
          <Image src="/logo.svg" alt="JEMP" width={28} height={28} priority />
          <span className="text-lg font-black tracking-tight text-white">JEMP</span>
        </a>

        <nav className="hidden items-center gap-8 md:flex">
          <a href={`${home}#features`} className={linkCls}>
            {t("features")}
          </a>
          <a href={`${home}#faq`} className={linkCls}>
            {t("faq")}
          </a>
          <a href={creatorHref} data-umami-event="creator-apply" data-umami-event-source="nav" className={linkCls}>
            {t("creator")}
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <LanguagePicker />
          <StoreBadges source="nav" locale={locale} size="sm" className="hidden lg:flex" />
          <DownloadLink
            source="nav-cta"
            className="rounded-xl bg-brand-gradient px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 lg:hidden"
          >
            {t("cta")}
          </DownloadLink>
        </div>
      </div>
    </header>
  );
}
