import { BenefitCards } from "@/components/benefit-cards";
import { CreatorCta } from "@/components/creator-cta";
import { Faq } from "@/components/faq";
import { ExerciseStatsBand } from "@/components/exercise-stats";
import { FeatureTabs } from "@/components/feature-tabs";
import { FinalCta } from "@/components/final-cta";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/hero";
import { Navbar } from "@/components/navbar";
import { SportGrid } from "@/components/sport-grid";
import { Testimonials } from "@/components/testimonials";

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <ExerciseStatsBand />
        <SportGrid />
        <FeatureTabs />
        <BenefitCards />
        <Testimonials />
        <Faq />
        <FinalCta />
        <CreatorCta />
      </main>
      <Footer />
    </>
  );
}
