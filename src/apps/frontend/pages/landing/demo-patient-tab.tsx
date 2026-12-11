import type { FC } from "react";

import type { DemoPatient } from "../../types";
import { readInitials } from "./landing-content";
import { findShadeIndex } from "./source-shade";

interface DemoPatientTabProperties {
  patient: DemoPatient;
  index: number;
  isActive: boolean;
  onChoose: () => void;
  referTab: (tab: HTMLButtonElement | null) => void;
}

const DemoPatientTab: FC<DemoPatientTabProperties> = ({
  index,
  isActive,
  onChoose,
  patient,
  referTab,
}) => (
  <button
    ref={referTab}
    type="button"
    role="tab"
    id={`pt-tab-${index}`}
    aria-selected={isActive}
    aria-controls="pt-panel"
    tabIndex={isActive ? 0 : -1}
    className={`prow ${isActive ? "on" : ""}`}
    onClick={onChoose}
  >
    <span className="pav" aria-hidden="true">
      {readInitials(patient.name)}
    </span>
    <span className="pmeta">
      <b>{patient.name}</b>
      <small>{patient.journey}</small>
      <code className="pmail">{patient.email}</code>
    </span>
    <span className="pdots" aria-hidden="true">
      {patient.sources.map((source) => (
        <i key={source} data-shade={findShadeIndex(source)} />
      ))}
    </span>
  </button>
);

export default DemoPatientTab;
