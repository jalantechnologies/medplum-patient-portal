import { useState, type FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientPanel from "./demo-patient-panel";
import DemoPatientTab from "./demo-patient-tab";
import useTabListKeyboard from "./tab-list-keyboard.hook";

const DemoPatientPicker: FC<{ demoPatients: DemoPatient[] }> = ({
  demoPatients,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const { moveByKey, referTab } = useTabListKeyboard(
    demoPatients.length,
    activeIndex,
    setActiveIndex,
  );
  const isPasswordShared =
    demoPatients.length > 1 &&
    new Set(demoPatients.map((patient) => patient.password)).size === 1;
  return (
    <div className="picker">
      <div
        className="plist"
        role="tablist"
        aria-label="Demo patients"
        aria-orientation="vertical"
        onKeyDown={moveByKey}
      >
        {demoPatients.map((patient, index) => (
          <DemoPatientTab
            key={patient.email}
            patient={patient}
            index={index}
            isActive={index === activeIndex}
            onChoose={() => setActiveIndex(index)}
            referTab={referTab(index)}
          />
        ))}
      </div>
      <DemoPatientPanel
        key={demoPatients[activeIndex].email}
        patient={demoPatients[activeIndex]}
        index={activeIndex}
        isPasswordShared={isPasswordShared}
      />
    </div>
  );
};

export default DemoPatientPicker;
