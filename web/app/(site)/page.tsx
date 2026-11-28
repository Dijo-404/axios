import { Agents } from "@/components/landing/Agents";
import { CtaBand } from "@/components/landing/CtaBand";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { PayAnyWay } from "@/components/landing/PayAnyWay";
import { Problem } from "@/components/landing/Problem";
import { Proof } from "@/components/landing/Proof";
import { StackMarquee } from "@/components/landing/StackMarquee";
import { SmoothScroll } from "@/components/ui/SmoothScroll";

// Colour rhythm down the page: cream hero, coral card, cream, forest band, peach card, navy band, soft CTA + stack strip.
export default function LandingPage() {
  return (
    <main className="flex flex-1 flex-col">
      {/* Lenis on the landing only: /connect and the app keep native scroll. */}
      <SmoothScroll />
      <Hero />
      <Problem />
      <HowItWorks />
      <Agents />
      <PayAnyWay />
      <Proof />
      <CtaBand />
      <StackMarquee />
    </main>
  );
}
