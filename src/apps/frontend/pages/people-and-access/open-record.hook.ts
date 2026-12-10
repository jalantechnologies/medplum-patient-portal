import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { startTransition } from "react";
import { useNavigate } from "react-router";

import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";
import { usePatientContext } from "../../contexts";

const useOpenRecord = () => {
  const { selectedPatient, selectPatient } = usePatientContext();
  const navigate = useNavigate();

  const openRecord = (patient: WithId<Patient>) => {
    void navigate(routes.HOME, { state: HEADING_FOCUS_STATE });
    startTransition(() => selectPatient(patient));
  };

  return { openRecord, openRecordIdentifier: selectedPatient.id };
};

export default useOpenRecord;
