import type { FC } from "react";

import LandingIcon from "./landing-icon";
import { DEVELOPER_LINKS, DEVELOPER_STEPS } from "./landing-content";

const DeveloperArchitecture: FC = () => (
  <div className="arch" data-reveal>
    <div className="arch-n">
      <LandingIcon name="spark" size={20} />
      <b>Your portal</b>
      <small>this code</small>
    </div>
    <div className="arch-w" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
    <div className="arch-n">
      <LandingIcon name="folder" size={20} />
      <b>Your Medplum project</b>
      <small>accounts and records</small>
    </div>
    <p className="arch-opt">
      <code>npm run load:example</code> adds the seven example patients.
    </p>
  </div>
);

const DeveloperSection: FC = () => (
  <section id="developers" className="sec dev" aria-labelledby="dev-h">
    <div className="wrap">
      <div className="dev-head" data-reveal>
        <p className="label label-inv">For developers</p>
        <h2 id="dev-h">Open source, built on Medplum</h2>
        <span className="lic">Apache License 2.0</span>
      </div>
      <ol className="flow-steps" data-reveal>
        {DEVELOPER_STEPS.map((step, index) => (
          <li key={step.command}>
            <span className="n">{index + 1}</span>
            <code>{step.command}</code>
            <span className="what">{step.purpose}</span>
          </li>
        ))}
      </ol>
      <DeveloperArchitecture />
      <ul className="dev-links" data-reveal>
        {DEVELOPER_LINKS.map((link) => (
          <li key={link.title}>
            <a href={link.address}>
              {link.title} <LandingIcon name="arrowUpRight" size={18} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default DeveloperSection;
