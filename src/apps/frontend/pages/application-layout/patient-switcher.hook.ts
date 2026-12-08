import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { useCallback, useEffect } from "react";

import constant from "../../constants";
import { usePatientContext } from "../../contexts";
import { useReader } from "../../hooks";
import { labelRecordChoice } from "../../utilities";

interface PatientOption {
  id: string;
  label: string;
}

const toOption = (
  accountPatient: WithId<Patient>,
  patient: WithId<Patient>,
): PatientOption => ({
  id: patient.id,
  label: labelRecordChoice(accountPatient, patient),
});

const compareLabels = (first: PatientOption, second: PatientOption): number =>
  first.label.localeCompare(second.label, constant.LOCALE);

const listDependentOptions = (
  patients: WithId<Patient>[],
  accountPatient: WithId<Patient>,
): PatientOption[] =>
  patients
    .filter(({ id }) => id !== accountPatient.id)
    .map((patient) => toOption(accountPatient, patient))
    .sort(compareLabels);

const usePatientSwitcher = () => {
  const {
    accountPatient,
    listPatients,
    patientListState,
    selectPatient,
    selectedPatient,
  } = usePatientContext();
  const { error, isLoading, result: patients } = useReader(patientListState);

  const loadPatients = useCallback(async () => {
    await Promise.allSettled([listPatients()]);
  }, [listPatients]);

  useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  const options = accountPatient
    ? [
        toOption(accountPatient, accountPatient),
        ...listDependentOptions(patients ?? [], accountPatient),
      ]
    : [];

  const choosePatient = (identifier: string) => {
    const chosenPatient = [accountPatient, ...(patients ?? [])].find(
      (patient) => patient?.id === identifier,
    );
    if (chosenPatient) {
      selectPatient(chosenPatient);
    }
  };

  return {
    choosePatient,
    loadPatients,
    options,
    hasPatientListFailed: error !== null,
    isPatientListLoading: isLoading,
    selectedOption: options.find(({ id }) => id === selectedPatient?.id),
  };
};

export default usePatientSwitcher;
