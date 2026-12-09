import { Fragment, type FC, type PropsWithChildren } from "react";

import { ApplicationShell } from "../../components";
import routes from "../../constants/routes";
import { useAuthenticationContext, usePatientContext } from "../../contexts";
import { nameAccountOwner } from "../../utilities";
import PatientSwitcher from "./patient-switcher";
import useRecordChoiceCleanup from "./record-choice-cleanup.hook";

const navigationItems = [
  { title: "Home", itemId: routes.HOME },
  { title: "Health profile", itemId: routes.HEALTH_PROFILE },
  { title: "Appointments", itemId: routes.APPOINTMENTS },
  { title: "Medications", itemId: routes.MEDICATIONS },
  { title: "Test results", itemId: routes.TEST_RESULTS },
  { title: "Health records", itemId: routes.HEALTH_RECORDS },
  { title: "Care plans", itemId: routes.CARE_PLANS },
];

const ApplicationLayout: FC<PropsWithChildren> = ({ children }) => {
  const { accountPatient, selectedPatient } = usePatientContext();
  const { fullName } = nameAccountOwner(accountPatient);
  const { isSignOutLoading, signOut } = useAuthenticationContext();
  const { isAddressForAnotherRecord } = useRecordChoiceCleanup();

  return (
    <ApplicationShell
      brand="Patient portal"
      navigationItems={navigationItems}
      patientName={fullName}
      patientSwitcher={<PatientSwitcher />}
      isSignOutLoading={isSignOutLoading}
      onSignOut={() => signOut()}
    >
      <Fragment key={selectedPatient?.id}>
        {isAddressForAnotherRecord ? null : children}
      </Fragment>
    </ApplicationShell>
  );
};

export default ApplicationLayout;
