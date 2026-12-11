import type { FC } from "react";

import type { DemoPatient } from "../../types";
import DemoCredential from "./demo-credential";
import DemoPatientNetwork from "./demo-patient-network";
import useDemoSignIn from "./demo-sign-in.hook";
import LandingIcon from "./landing-icon";

interface DemoPatientPanelProperties {
  patient: DemoPatient;
  index: number;
  isPasswordShared: boolean;
}

const DemoPatientSignIn: FC<{ patient: DemoPatient }> = ({ patient }) => {
  const { isSignInLoading, signInAsDemoPatient, signInError } = useDemoSignIn();
  const [firstName] = patient.name.split(" ");
  return (
    <>
      <button
        type="button"
        className="btn btn-pri btn-block"
        onClick={() => void signInAsDemoPatient(patient)}
        aria-disabled={isSignInLoading}
        aria-busy={isSignInLoading}
        data-testid="demo-patient-sign-in"
      >
        Sign in as {firstName} <LandingIcon name="arrow" size={18} />
      </button>
      {signInError && (
        <p
          className="pp-error"
          role="alert"
          data-testid="demo-patient-sign-in-error"
        >
          {signInError}
        </p>
      )}
    </>
  );
};

const DemoPatientPanel: FC<DemoPatientPanelProperties> = ({
  index,
  isPasswordShared,
  patient,
}) => (
  <div
    className="ppanel"
    role="tabpanel"
    id="pt-panel"
    aria-labelledby={`pt-tab-${index}`}
    data-testid="demo-patient-panel"
  >
    <div className="pp-top">
      <DemoPatientNetwork patient={patient} />
      <div className="pp-copy">
        <p className="tag">{patient.journey}</p>
        <h3>{patient.name}</h3>
        <p className="shows">{patient.record}</p>
      </div>
    </div>
    <dl className="creds">
      <DemoCredential
        label="Email"
        value={patient.email}
        patientName={patient.name}
        testIdentifier="demo-patient-email"
      />
      <DemoCredential
        label="Password"
        value={patient.password}
        patientName={patient.name}
        testIdentifier="demo-patient-password"
      />
    </dl>
    <DemoPatientSignIn patient={patient} />
    <p className="pp-note">
      <LandingIcon name="users" size={16} />{" "}
      {isPasswordShared && "Every demo patient uses the same password. "}
      Everyone signed in as the same patient shares that account, and can see
      the others from the past hour.
    </p>
  </div>
);

export default DemoPatientPanel;
