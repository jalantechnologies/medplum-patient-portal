import { isResourceWithId, type WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, useState, type FC, type PropsWithChildren } from "react";

import { RESOURCE_TYPE } from "../constants/fhir";
import { PatientContext } from "../contexts";
import { useAsynchronousResultState } from "../hooks";
import { PatientService } from "../services";

export const PatientProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum, profile } = useMedplumContext();
  const patientService = useMemo(() => new PatientService(medplum), [medplum]);
  const { load: listPatients, state: patientListState } =
    useAsynchronousResultState(patientService.listPatients);
  const [chosenPatient, setChosenPatient] = useState<WithId<Patient>>();

  const accountPatient = isResourceWithId<Patient>(
    profile,
    RESOURCE_TYPE.PATIENT,
  )
    ? profile
    : undefined;
  const selectedPatient = chosenPatient ?? accountPatient;

  const value = useMemo(
    () => ({
      accountPatient,
      listPatients,
      patientListState,
      selectPatient: setChosenPatient,
      selectedPatient,
    }),
    [accountPatient, listPatients, patientListState, selectedPatient],
  );

  return (
    <PatientContext.Provider value={value}>{children}</PatientContext.Provider>
  );
};
