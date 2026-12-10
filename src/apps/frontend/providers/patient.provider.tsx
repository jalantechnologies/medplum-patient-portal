import {
  isResourceWithId,
  type ProfileResource,
  type WithId,
} from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, useState, type FC, type PropsWithChildren } from "react";

import { RESOURCE_TYPE } from "../constants/fhir";
import { PatientContext } from "../contexts";
import { useAsynchronousResultState } from "../hooks";
import { PatientService } from "../services";
import type { AsynchronousResultState } from "../types";

const readAccountPatient = (
  profile: ProfileResource | undefined,
): WithId<Patient> => {
  if (!isResourceWithId<Patient>(profile, RESOURCE_TYPE.PATIENT)) {
    throw new Error("PatientProvider must be used inside ProtectedRoute");
  }
  return profile;
};

const isDropped = (
  patient: WithId<Patient> | undefined,
  { hasAnswer, result }: AsynchronousResultState<WithId<Patient>[]>,
) =>
  patient !== undefined &&
  hasAnswer &&
  !(result ?? []).some(({ id }) => id === patient.id);

export const PatientProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum, profile } = useMedplumContext();
  const accountPatient = readAccountPatient(profile);
  const patientService = useMemo(() => new PatientService(medplum), [medplum]);
  const { load: listPatients, state: patientListState } =
    useAsynchronousResultState(patientService.listPatients);
  const [chosenPatient, setChosenPatient] = useState<WithId<Patient>>();
  const isChosenPatientDropped = isDropped(chosenPatient, patientListState);
  if (isChosenPatientDropped) {
    setChosenPatient(undefined);
  }
  const selectedPatient =
    (isChosenPatientDropped ? undefined : chosenPatient) ?? accountPatient;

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
