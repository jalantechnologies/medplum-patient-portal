import type { FC } from "react";
import { Link } from "react-router";

import routes from "../../constants/routes";
import HeroDiagram from "./hero-diagram";
import LandingIcon from "./landing-icon";

interface HeroSectionProperties {
  hasDemoPatients: boolean;
  isSignUpEnabled: boolean;
}

const HeroActions: FC<HeroSectionProperties> = ({
  hasDemoPatients,
  isSignUpEnabled,
}) => (
  <div className="ctas">
    {hasDemoPatients && (
      <a className="btn btn-pri" href="#demo" data-testid="try-demo-patient">
        Try a demo patient <LandingIcon name="arrow" size={18} />
      </a>
    )}
    {isSignUpEnabled && (
      <Link
        className="btn btn-sec"
        to={routes.SIGN_UP}
        data-testid="landing-create-account"
      >
        Create account
      </Link>
    )}
    <Link
      className="btn btn-sec"
      to={routes.SIGN_IN}
      data-testid="landing-sign-in"
    >
      Sign in
    </Link>
  </div>
);

const HeroSection: FC<HeroSectionProperties> = ({
  hasDemoPatients,
  isSignUpEnabled,
}) => (
  <section id="top" className="hero" aria-labelledby="top-h">
    <div className="wrap hero-grid">
      <div className="hero-copy">
        <p className="label">Patient portal · open source</p>
        <h1 id="top-h">Your health, connected</h1>
        <p className="lede">
          One account for the records of every clinic and hospital you visit.
          Each record shows where it came from.
        </p>
        <HeroActions
          hasDemoPatients={hasDemoPatients}
          isSignUpEnabled={isSignUpEnabled}
        />
        <ul className="for">
          <li data-testid="landing-audience-patients">
            <LandingIcon name="user" size={18} /> For patients
          </li>
          <li data-testid="landing-audience-developers">
            <LandingIcon name="command" size={18} /> For developers
          </li>
          {hasDemoPatients && (
            <li data-testid="landing-synthetic-demo-data">
              <LandingIcon name="shield" size={18} /> Synthetic demo data
            </li>
          )}
        </ul>
      </div>
      <HeroDiagram />
    </div>
  </section>
);

export default HeroSection;
