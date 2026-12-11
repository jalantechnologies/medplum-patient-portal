import type { FC } from "react";
import { Link } from "react-router";

import routes from "../../constants/routes";
import BrandMark from "./brand-mark";

const LandingHeader: FC<{ hasDemoPatients: boolean }> = ({
  hasDemoPatients,
}) => (
  <header className="hdr">
    <div className="wrap hdr-row">
      <a href="#top" className="brand">
        <BrandMark />
        <span>Patient portal</span>
        <span className="visually-hidden">, back to top</span>
      </a>
      <nav className="hdr-nav" aria-label="Sections">
        <a href="#inside">What&apos;s inside</a>
        {hasDemoPatients && (
          <a href="#demo" data-testid="landing-header-demo-patients">
            Demo patients
          </a>
        )}
        <a href="#developers">Developers</a>
      </nav>
      <Link
        className="btn btn-sec btn-sm"
        to={routes.SIGN_IN}
        data-testid="landing-header-sign-in"
      >
        Sign in
      </Link>
    </div>
  </header>
);

export default LandingHeader;
