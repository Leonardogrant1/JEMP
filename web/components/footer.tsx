import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { StoreBadges } from "@/components/store-badges";

export async function Footer() {
  const t = await getTranslations("footer");
  const locale = await getLocale();
  const creatorHref = locale === "de" ? "/creator-application" : `/${locale}/creator-application`;
  const linkCls = "text-sm text-white/45 hover:text-white transition-colors";

  return (
    <footer className="border-t border-white/[0.06] px-6 pb-10 pt-16">
      <div className="mx-auto grid max-w-6xl gap-12 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="mb-3 flex items-center gap-2.5">
            <Image src="/logo.svg" alt="JEMP" width={26} height={26} />
            <span className="text-lg font-black tracking-tight">JEMP</span>
          </div>
          <p className="mb-5 max-w-xs text-sm text-white/45">{t("tagline")}</p>
          <StoreBadges source="footer" locale={locale} size="sm" />
        </div>
        <nav className="flex flex-col gap-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/30">{t("legal")}</p>
          <Link href="/imprint" className={linkCls}>
            {t("impressum")}
          </Link>
          <Link href="/privacy-policy" className={linkCls}>
            {t("privacy")}
          </Link>
          <Link href="/terms-of-service" className={linkCls}>
            {t("terms")}
          </Link>
        </nav>
        <nav className="flex flex-col gap-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-white/30">{t("company")}</p>
          <a href="#faq" className={linkCls}>
            FAQ
          </a>
          <a href={creatorHref} className={linkCls}>
            {t("creator")}
          </a>
          <a href="mailto:info@northbyte.studio" className={linkCls}>
            {t("contact")}
          </a>
        </nav>
      </div>
      <p className="mx-auto mt-14 max-w-6xl text-xs text-white/30">
        © {new Date().getFullYear()} {t("copyright")}
      </p>
    </footer>
  );
}
