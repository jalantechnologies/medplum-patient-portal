import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "./landing.css";

import type { FC } from "react";

import { configuration } from "../../configuration";
import BrandMark from "./brand-mark";
import DeveloperSection from "./developer-section";
import HeroSection from "./hero-section";
import LandingHeader from "./landing-header";
import { DemoPatientSection, PageTourSection } from "./landing-sections";
import useRevealOnScroll from "./reveal-on-scroll.hook";
import useScrollToAddressSection from "./section-address.hook";

const LandingFooter: FC<{ hasDemoPatients: boolean }> = ({
  hasDemoPatients,
}) => (
  <footer className="ftr">
    <div className="wrap ftr-row">
      <span className="brand brand-sm">
        <BrandMark />
        <span>Patient portal</span>
      </span>
      {hasDemoPatients && (
        <p data-testid="landing-footer-notice">
          Prototype · all data shown is synthetic. Not a medical service. For a
          medical emergency, call 911.
        </p>
      )}
    </div>
  </footer>
);

const Landing: FC = () => {
  useRevealOnScroll();
  useScrollToAddressSection();
  const { demoPatients, isSignUpEnabled } = configuration;
  const hasDemoPatients = demoPatients.length > 0;
  return (
    <div className="landing" data-testid="landing">
      <a className="skip" href="#main">
        Skip to content
      </a>
      {hasDemoPatients && (
        <p className="proto-bar" data-testid="landing-synthetic-data-notice">
          <b>Prototype</b> · Synthetic data
        </p>
      )}
      <LandingHeader hasDemoPatients={hasDemoPatients} />
      <main id="main">
        <HeroSection
          hasDemoPatients={hasDemoPatients}
          isSignUpEnabled={isSignUpEnabled}
        />
        <PageTourSection />
        {hasDemoPatients && <DemoPatientSection demoPatients={demoPatients} />}
        <DeveloperSection />
      </main>
      <LandingFooter hasDemoPatients={hasDemoPatients} />
    </div>
  );
};

export default Landing;
