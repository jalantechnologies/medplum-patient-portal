import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { createContext, useContext } from "react";

import type { AsynchronousResultState, Nullable } from "../types";

type PatientContextType = {
  accountPatient: WithId<Patient> | undefined;
  listPatients: () => Promise<Nullable<WithId<Patient>[]>>;
  patientListState: AsynchronousResultState<WithId<Patient>[]>;
  selectPatient: (patient: WithId<Patient>) => void;
  selectedPatient: WithId<Patient> | undefined;
};

export const PatientContext = createContext<Nullable<PatientContextType>>(null);

export const usePatientContext = (): PatientContextType => {
  const patientContext = useContext(PatientContext);
  if (!patientContext) {
    throw new Error("usePatientContext must be used inside PatientProvider");
  }
  return patientContext;
};
