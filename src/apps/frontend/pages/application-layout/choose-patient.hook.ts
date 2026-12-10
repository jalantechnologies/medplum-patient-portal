import type { WithId } from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { startTransition } from "react";
import { useSearchParams } from "react-router";

import { usePatientContext } from "../../contexts";
import { useRecordAddress } from "../../hooks";

const useChoosePatient = (patients: WithId<Patient>[]) => {
  const { accountPatient, selectPatient, selectedPatient } =
    usePatientContext();
  const [, setSearchParameters] = useSearchParams();
  const { removeRecordChoices } = useRecordAddress();

  return (identifier: string) => {
    const chosenPatient = [accountPatient, ...patients].find(
      ({ id }) => id === identifier,
    );
    if (chosenPatient && chosenPatient.id !== selectedPatient.id) {
      setSearchParameters(removeRecordChoices, { replace: true });
      startTransition(() => selectPatient(chosenPatient));
    }
  };
};

export default useChoosePatient;
