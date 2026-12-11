import type { FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientPicker from "./demo-patient-picker";
import PageTour from "./page-tour";

export const PageTourSection: FC = () => (
  <section id="inside" className="sec" aria-labelledby="inside-h">
    <div className="wrap">
      <div className="sec-head" data-reveal>
        <h2 id="inside-h">What you find inside</h2>
        <p className="sec-sub">
          Eight pages, one record. Pick one, or watch the tour.
        </p>
      </div>
      <div data-reveal>
        <PageTour />
      </div>
    </div>
  </section>
);

export const DemoPatientSection: FC<{ demoPatients: DemoPatient[] }> = ({
  demoPatients,
}) => (
  <section
    id="demo"
    className="sec sec-grey"
    aria-labelledby="demo-h"
    data-testid="demo-patients"
  >
    <div className="wrap">
      <div className="sec-head" data-reveal>
        <h2 id="demo-h">Try a demo patient</h2>
        <p className="sec-sub">Pick a journey. Every record is synthetic.</p>
      </div>
      <div data-reveal>
        <DemoPatientPicker demoPatients={demoPatients} />
      </div>
    </div>
  </section>
);
