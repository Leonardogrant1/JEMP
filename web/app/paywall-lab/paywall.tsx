"use client";
import { useState, type ReactNode } from "react";
import { COPY, PRICES, type Locale, type Plan, type Platform } from "./copy";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import s from "./paywall.module.css";

// a2 = a scrollbar, Kaufbutton klebt unten; std = a2 ohne Neujahr/Rabatt (Variante B im A/B-Test ab 11.01.)
// Motive für A/A2: sportneutral (Training statt einer Sportart)
export const PHOTOS = {
  box: "url(/images/paywall/box.jpg) 100% -10dvh / auto max(63dvh, 126vw) no-repeat",
  ball: "url(/images/paywall/ball.jpg) 56% -3.5dvh / auto max(60dvh, 101vw) no-repeat",
  ropes: "url(/images/paywall/ropes.jpg) 70% -18dvh / auto max(68dvh, 126vw) no-repeat",
};
export type Photo = keyof typeof PHOTOS;
export type Variant = "a" | "a2" | "b" | "c" | "std";
type Props = { variant: Variant; trial: boolean; promo?: string; image: Photo; locale: Locale; platform: Platform; safe: { top: number; bottom: number }; frame: "island" | "bar" | "punch" | null; screen?: ReactNode };

const Check = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export function Paywall({ variant, trial, promo, image, locale, platform, safe, frame, screen }: Props) {
  const [plan, setPlan] = useState<Plan>("yearly");
  const t = COPY[locale];
  const base = PRICES[locale];
  // mit Creator-Code gelten die Promo-Produkte, die normalen Preise stehen durchgestrichen daneben
  const p = promo ? { ...base, yearly: base.promoYearly, yearlyPerMonth: base.promoPerMonth, monthly: base.promoMonthly } : base;
  const yearly = variant === "b" || plan === "yearly";
  const std = variant === "std";
  const scroll = variant === "a2" || std;
  // echte App-Store-Bewertungen, dieselben wie auf der Website
  const items = (locale === "de" ? de : en).testimonials.items;
  const reviews = ["Galli991", "John Brandon lee", "alexxxxxytdf"].map((n) => items.find((i) => i.name === n)!);
  const photo = variant === "a" || scroll;
  const title = t[variant === "a2" ? "a" : variant].title;

  const ctaText = !yearly ? t.ctaMonthly : !std ? t.ctaYearly : trial ? t.std.ctaTrial : t.std.ctaYearly;
  const legalText = !yearly ? t.legalMonthly(p.monthly) : !std ? t.legalYearly(p.offer, p.yearly) : trial ? t.std.legalTrial(p.yearly) : t.std.legalYearly(p.yearly);

  const card = (id: Plan, cols: boolean) => (
    <button type="button" role="radio" aria-checked={plan === id} className={s.plan} onClick={() => setPlan(id)}>
      <span className={s.radio}><Check size={14} /></span>
      <span className={s.planMain}>
        <span className={s.name}>
          {t[id]}
          {id === "yearly" && (!std || trial) && <span className={s.badge}>{std ? t.std.badge : t.off}{cols && ` ${t.firstYear}`}</span>}
        </span>
        {!cols && <span className={s.small}>{id !== "yearly" ? t.flexible : promo ? t.only(p.yearlyPerMonth) : std ? t.std.perMonth(p.yearlyPerMonth) : t.only(p.offerPerMonth)}</span>}
      </span>
      <span className={s.price}>
        {id === "yearly" && std ? (
          <>
            <strong>{p.yearly}</strong>
            <span className={s.small} style={{ display: "block" }}>{promo && <s>{base.yearly}</s>}{t.std.aYear}</span>
          </>
        ) : id === "yearly" ? (
          <>
            {!cols && <s>{p.yearly}</s>}
            <strong>{p.offer}</strong>
            {cols && <s style={{ margin: "0 0 0 6px" }}>{p.yearly}</s>}
            <span className={s.small} style={{ display: "block" }}>{cols ? t.only(p.offerPerMonth) : t.firstYear}</span>
          </>
        ) : (
          <>
            <strong>{p.monthly}</strong>
            <span className={s.small} style={{ display: "block" }}>{promo && <s>{base.monthly}</s>}{t.aMonth}</span>
          </>
        )}
      </span>
    </button>
  );
  const features = (n: number) => (
    <ul className={s.features}>
      {t.features.slice(0, n).map((f) => <li key={f}><Check />{f}</li>)}
    </ul>
  );
  const rating = <div className={s.rating}><b>★★★★★</b>{t.rating}</div>;
  const footer = (
    <>
      <p className={s.legal}>
        {yearly ? t.legalYearly(p.offer, p.yearly) : t.legalMonthly(p.monthly)}
        {yearly && platform === "ios" && <><br />{t.redeem}</>}
      </p>
    </>
  );
  const linksRow = (bottom: number) => (
    <div className={s.links} style={{ paddingBottom: bottom }}>
      <button type="button">{t.restore}</button>
      <button type="button">{t.terms}</button>
      <button type="button">{t.privacy}</button>
    </div>
  );
  const links = linksRow(safe.bottom);
  const heading = <h1 className={s.title}>{title[0]}<br />{title[1]}</h1>;

  return (
    <main className={`${s.root} ${variant === "c" ? s.light : ""}`} lang={locale}>
      <style>{"nextjs-portal{display:none!important}"}</style>
      {frame && (
        <div className={s.status} style={{ height: safe.top }}>
          <span>9:41</span>
          <span style={{ fontSize: 13 }}>100 %</span>
          {frame === "island" && <i className={s.island} />}
          {frame === "punch" && <i className={s.punch} />}
        </div>
      )}
      <button type="button" className={s.close} style={{ top: safe.top }} aria-label={t.close}>
        <span>
          <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" /></svg>
        </span>
      </button>

      {photo && (
        <>
          <div className={s.photo} style={{ top: Math.max(0, safe.top - 14), background: PHOTOS[image] }} />
          <div className={s.body}>
            <div className={scroll ? s.fold : s.full}>
              <div className={s.push} style={{ paddingTop: safe.top + 60 }} />
              {promo && <span className={`${s.pill} ${s.code}`}>{t.std.promoPill(promo).map((x, i) => (i === 1 ? <b key={i}>{x}</b> : <span key={i}>{x}</span>))}</span>}
              {!promo && (!std || trial) && <span className={s.pill}>{std ? t.std.pill : t.deadline}</span>}
              <div style={{ height: 12 }} />
              {heading}
              <div className={s.proof}>{rating}</div>
              {features(3)}
              <div role="radiogroup" className={s.plans} style={{ marginTop: 20 }}>{card("yearly", false)}{card("monthly", false)}</div>
            </div>
            {scroll ? (
              <>
                {std && trial && (
                  <section className={s.section}>
                    <h2>{t.std.stepsTitle}</h2>
                    <div className={s.steps}>
                      {t.std.steps(p.yearly).map(([head, text]) => (
                        <div key={head} className={s.step}><i className={s.dot} /><div><strong>{head}</strong><span className={s.small} style={{ fontSize: 15 }}>{text}</span></div></div>
                      ))}
                    </div>
                  </section>
                )}
                <section className={s.section}>
                  <h2>{t.reviewsTitle}</h2>
                  <div className={s.reviews}>
                    {reviews.map((r) => (
                      <figure key={r.name}><b>★★★★★</b><blockquote>{r.quote}</blockquote><figcaption>{r.name} · {r.role}</figcaption></figure>
                    ))}
                  </div>
                </section>
                <section className={s.section}>
                  <h2>{t.insideTitle}</h2>
                  <ul className={s.inside}>
                    {t.inside.map(([head, text]) => <li key={head}><Check size={20} /><div><strong>{head}</strong><span>{text}</span></div></li>)}
                  </ul>
                </section>
                <section className={s.section}>
                  <h2>{t.faqTitle}</h2>
                  <dl className={s.faq}>
                    {std ? (
                      <>{promo && <><dt>{t.std.faqPromo}</dt><dd>{t.std.faqPromoText}</dd></>}<dt>{t.std.faqCancel}</dt><dd>{t.std.faqCancelText[platform]}</dd></>
                    ) : (
                      <>
                        <dt>{t.faqRedeem}</dt><dd>{t.faqRedeemText[platform]}</dd>
                        <dt>{t.faqAfter}</dt><dd>{t.faqAfterText(p.yearly)}</dd>
                      </>
                    )}
                    <dt>{t.faqGym}</dt><dd>{t.faqGymText}</dd>
                  </dl>
                </section>
                <div style={{ marginTop: 20 }}>{linksRow(0)}</div>
                <div className={s.sticky} style={{ paddingBottom: Math.max(12, safe.bottom) }}>
                  <button type="button" className={s.cta}>{ctaText}</button>
                  <p className={s.legal}>{legalText}</p>
                </div>
              </>
            ) : (
              <>
                <button type="button" className={s.cta}>{yearly ? t.ctaYearly : t.ctaMonthly}</button>
                {footer}
                {links}
              </>
            )}
          </div>
        </>
      )}

      {variant === "b" && (
        <>
          <div className={s.glow} />
          <div className={s.body} style={{ paddingTop: safe.top + 8 }}>
            <div className={s.push} style={{ paddingTop: "4dvh" }} />
            <span className={`${s.pill} ${s.center}`}>{t.deadline}</span>
            <div className={s.huge} style={{ margin: "14px 0 12px" }}>{t.off}</div>
            <h1 className={`${s.title} ${s.center}`} style={{ fontSize: 30 }}>{title[0]}<br />{title[1]}</h1>
            <div className={s.push} style={{ paddingTop: "2dvh" }} />
            <div className={s.steps}>
              <div className={s.step}><i className={s.dot} /><div><strong>{t.today}</strong><span className={s.small} style={{ fontSize: 15 }}>{t.todayText(p.offer)}</span></div></div>
              <div className={s.step}><i className={s.dot} /><div><strong>{t.later}</strong><span className={s.small} style={{ fontSize: 15 }}>{t.laterText(p.yearly)}</span></div></div>
            </div>
            {features(3)}
            <div className={s.push} style={{ paddingTop: 14 }} />
            <button type="button" className={`${s.cta} ${s.white}`} style={{ marginTop: 0 }}>{t.ctaYearly}</button>
            {footer}
            <button type="button" className={s.textBtn}>{t.monthlyLink(`${p.monthly}${t.perMonth}`)}</button>
            {links}
          </div>
        </>
      )}

      {variant === "c" && (
        <>
          <div className={s.lightGlow} />
          <div className={s.stage} style={{ top: safe.top + 14 }}>{screen}</div>
          <div className={s.body}>
            <div className={s.push} style={{ paddingTop: `calc(${safe.top}px + 14.5dvh)` }} />
            <div className={s.sheet}>
            <span className={`${s.pill} ${s.center}`}>{t.deadline}</span>
            <div style={{ height: 12 }} />
            <div className={s.center}>{heading}</div>
            {features(3)}
            <div role="radiogroup" className={`${s.plans} ${s.cols}`} style={{ marginTop: 28 }}>{card("yearly", true)}{card("monthly", true)}</div>
            <button type="button" className={s.cta}>{yearly ? t.ctaYearly : t.ctaMonthly}</button>
            {footer}
            <div style={{ height: 8 }} />
            {rating}
            {links}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
